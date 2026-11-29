"""Invoice extraction module using PyMuPDF and Google GenAI multi-model fallback chain."""

from __future__ import annotations

import json
import re
from decimal import Decimal
from pathlib import Path

import fitz  # PyMuPDF
from google.genai import types
from pydantic import BaseModel, Field

from backend.config import (
    EXTRACTION_THINKING_LEVEL,
    LedgerGuardLLMError,
    call_gemini_with_fallback,
    get_gemini_api_key,
)
from backend.schemas import ExtractedInvoice, InvoiceLineItem, TokenUsage


class _LLMLineItem(BaseModel):
    description: str = Field(..., description="Item or service description")
    hsn_code: str = Field(default="", description="4-to-8 digit HSN or SAC code")
    qty: float = Field(default=1.0, description="Quantity")
    unit_price: float = Field(default=0.0, description="Unit price before tax in INR")
    taxable_value: float = Field(default=0.0, description="Line taxable value in INR")
    cgst_rate: float = Field(default=0.0, description="CGST % rate")
    sgst_rate: float = Field(default=0.0, description="SGST % rate")
    igst_rate: float = Field(default=0.0, description="IGST % rate")
    tax_amount: float = Field(default=0.0, description="Line tax amount in INR")
    line_total: float = Field(default=0.0, description="Line total inclusive of tax in INR")


class _LLMExtractedInvoice(BaseModel):
    invoice_number: str = Field(default="", description="Invoice number")
    invoice_date: str = Field(default="", description="Invoice date in YYYY-MM-DD format")
    supplier_name: str = Field(default="", description="Supplier legal or trade name")
    supplier_gstin: str = Field(default="", description="15-character supplier GSTIN")
    buyer_gstin: str = Field(default="", description="15-character buyer GSTIN")
    place_of_supply: str = Field(default="", description="Place of supply state name or 2-digit code")
    line_items: list[_LLMLineItem] = Field(default_factory=list)
    subtotal: float = Field(default=0.0, description="Invoice taxable subtotal in INR")
    total_tax: float = Field(default=0.0, description="Total GST tax amount in INR")
    grand_total: float = Field(default=0.0, description="Grand total payable in INR")
    extraction_confidence: float = Field(default=0.95, description="Confidence score between 0 and 1")
    is_reverse_charge: bool = Field(default=False, description="True if reverse charge applies")


EXTRACTION_PROMPT = """You are an expert Indian GST invoice parser.
Extract every field from the provided supplier tax invoice verbatim without doing any math corrections or auto-fixing errors.
CRITICAL:
- Preserve the EXACT numbers printed on the invoice for qty, unit_price, taxable_value, cgst_rate, sgst_rate, igst_rate, tax_amount, line_total, subtotal, total_tax, and grand_total — even if they look mathematically inconsistent.
- Preserve supplier_gstin, buyer_gstin, hsn_code, and place_of_supply verbatim.
- Convert invoice_date to YYYY-MM-DD if possible.
- If a field is missing on the document, return an empty string "" or 0.0 and lower extraction_confidence accordingly.
"""


def _to_decimal_invoice(raw: _LLMExtractedInvoice) -> ExtractedInvoice:
    items = [
        InvoiceLineItem(
            description=it.description.strip(),
            hsn_code=re.sub(r"\s+", "", it.hsn_code or ""),
            qty=Decimal(str(it.qty)),
            unit_price=Decimal(str(it.unit_price)),
            taxable_value=Decimal(str(it.taxable_value)),
            cgst_rate=Decimal(str(it.cgst_rate)),
            sgst_rate=Decimal(str(it.sgst_rate)),
            igst_rate=Decimal(str(it.igst_rate)),
            tax_amount=Decimal(str(it.tax_amount)),
            line_total=Decimal(str(it.line_total)),
        )
        for it in raw.line_items
    ]
    return ExtractedInvoice(
        invoice_number=raw.invoice_number.strip(),
        invoice_date=raw.invoice_date.strip(),
        supplier_name=raw.supplier_name.strip(),
        supplier_gstin=raw.supplier_gstin.strip().upper(),
        buyer_gstin=raw.buyer_gstin.strip().upper(),
        place_of_supply=raw.place_of_supply.strip(),
        line_items=items,
        subtotal=Decimal(str(raw.subtotal)),
        total_tax=Decimal(str(raw.total_tax)),
        grand_total=Decimal(str(raw.grand_total)),
        extraction_confidence=max(0.0, min(1.0, float(raw.extraction_confidence))),
        is_reverse_charge=bool(raw.is_reverse_charge),
    )


def _extract_pdf_payload(file_bytes: bytes) -> tuple[str, list[bytes]]:
    """Extract PDF text via PyMuPDF and render PNG pages as fallback for scanned PDFs."""
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    texts: list[str] = []
    images: list[bytes] = []
    try:
        for page in doc:
            texts.append(page.get_text("text"))
        combined_text = "\n".join(texts).strip()
        if len(combined_text) < 80:
            for page in doc[:4]:
                pix = page.get_pixmap(dpi=150)
                images.append(pix.tobytes("png"))
        return combined_text, images
    finally:
        doc.close()


def extract_invoice_from_file(
    file_bytes: bytes,
    filename: str,
    mock: bool = False,
) -> tuple[ExtractedInvoice, TokenUsage]:
    """Extract structured invoice data from PDF, image, or JSON upload."""
    ext = Path(filename or "upload.pdf").suffix.lower()

    if ext == ".json":
        try:
            payload = json.loads(file_bytes.decode("utf-8"))
            inv = ExtractedInvoice.model_validate(payload)
            return inv, TokenUsage(input_tokens=0, output_tokens=0, total_tokens=0, model="Rule Engine Verified")
        except Exception as exc:
            raise LedgerGuardLLMError(
                code="INVALID_JSON_INVOICE",
                message=f"Could not parse uploaded JSON invoice: {exc}",
                status_code=400,
            ) from exc

    if mock:
        if ext == ".pdf":
            text, _ = _extract_pdf_payload(file_bytes)
            inv_no_m = re.search(r"Invoice\s*No:\s*([A-Za-z0-9\-/]+)", text)
            sup_m = re.search(r"Supplier:\s*(.+)", text)
            sg_m = re.search(r"Supplier\s*GSTIN:\s*([A-Z0-9]+)", text)
            bg_m = re.search(r"Buyer\s*GSTIN:\s*([A-Z0-9]+)", text)
            pos_m = re.search(r"Place\s*of\s*Supply:\s*(.+)", text)
            date_m = re.search(r"Invoice\s*Date:\s*([0-9\-/]+)", text)
            return ExtractedInvoice(
                invoice_number=inv_no_m.group(1).strip() if inv_no_m else "MOCK-001",
                invoice_date=date_m.group(1).strip() if date_m else "2026-11-20",
                supplier_name=sup_m.group(1).strip() if sup_m else "Mock Supplier",
                supplier_gstin=sg_m.group(1).strip() if sg_m else "",
                buyer_gstin=bg_m.group(1).strip() if bg_m else "",
                place_of_supply=pos_m.group(1).strip() if pos_m else "",
                line_items=[],
                subtotal=Decimal("0"),
                total_tax=Decimal("0"),
                grand_total=Decimal("0"),
                extraction_confidence=0.95,
            ), TokenUsage(input_tokens=120, output_tokens=80, total_tokens=200, model="mock")

    api_key = get_gemini_api_key()
    contents: list = [EXTRACTION_PROMPT]

    if ext == ".pdf":
        text, images = _extract_pdf_payload(file_bytes)
        if text:
            contents.append(f"INVOICE TEXT EXTRACTED VIA PYMUPDF:\n{text}")
        for img in images:
            contents.append(types.Part.from_bytes(data=img, mime_type="image/png"))
        if not text and not images:
            raise LedgerGuardLLMError(
                code="EMPTY_PDF",
                message="Uploaded PDF contained no extractable text or renderable pages.",
                status_code=400,
            )
    elif ext in {".png", ".jpg", ".jpeg", ".webp"}:
        mime = "image/jpeg" if ext in {".jpg", ".jpeg"} else f"image/{ext.lstrip('.')}"
        contents.append(types.Part.from_bytes(data=file_bytes, mime_type=mime))
    else:
        raise LedgerGuardLLMError(
            code="UNSUPPORTED_FILE_TYPE",
            message=f"Unsupported file format '{ext}'. Upload a PDF, PNG, JPG, or JSON invoice.",
            status_code=400,
        )

    parsed, usage_dict, _ = call_gemini_with_fallback(
        api_key=api_key,
        contents=contents,
        response_schema=_LLMExtractedInvoice,
        thinking_level=EXTRACTION_THINKING_LEVEL,
    )
    return _to_decimal_invoice(parsed), TokenUsage(**usage_dict)
