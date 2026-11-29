"""Strict Pydantic v2 schemas for LedgerGuard extraction, auditing, and reporting."""

from __future__ import annotations

from decimal import Decimal
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, PlainSerializer


MoneyDecimal = Annotated[
    Decimal,
    PlainSerializer(lambda v: float(v), return_type=float, when_used="json"),
]


class InvoiceLineItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    description: str = Field(..., description="Line item goods/service description")
    hsn_code: str = Field(default="", description="4 to 8 digit HSN/SAC code")
    qty: MoneyDecimal = Field(default=Decimal("1"), description="Quantity billed")
    unit_price: MoneyDecimal = Field(default=Decimal("0"), description="Pre-tax unit price in INR")
    taxable_value: MoneyDecimal = Field(default=Decimal("0"), description="Line taxable value in INR")
    cgst_rate: MoneyDecimal = Field(default=Decimal("0"), description="CGST percentage rate (e.g. 9)")
    sgst_rate: MoneyDecimal = Field(default=Decimal("0"), description="SGST percentage rate (e.g. 9)")
    igst_rate: MoneyDecimal = Field(default=Decimal("0"), description="IGST percentage rate (e.g. 18)")
    tax_amount: MoneyDecimal = Field(default=Decimal("0"), description="Total GST tax charged on this line in INR")
    line_total: MoneyDecimal = Field(default=Decimal("0"), description="Line total inclusive of tax in INR")


class ExtractedInvoice(BaseModel):
    model_config = ConfigDict(extra="ignore")

    invoice_number: str = Field(default="", description="Tax invoice number")
    invoice_date: str = Field(default="", description="Invoice issue date (YYYY-MM-DD preferred)")
    supplier_name: str = Field(default="", description="Legal/trade name of supplier")
    supplier_gstin: str = Field(default="", description="15-character GSTIN of supplier")
    buyer_gstin: str = Field(default="", description="15-character GSTIN of buyer/recipient")
    place_of_supply: str = Field(default="", description="State name or 2-digit GST state code")
    line_items: list[InvoiceLineItem] = Field(default_factory=list)
    subtotal: MoneyDecimal = Field(default=Decimal("0"), description="Total taxable value before GST in INR")
    total_tax: MoneyDecimal = Field(default=Decimal("0"), description="Total GST charged across invoice in INR")
    grand_total: MoneyDecimal = Field(default=Decimal("0"), description="Final payable invoice total in INR")
    extraction_confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    is_reverse_charge: bool = Field(default=False, description="Whether reverse charge mechanism (RCM) applies")


class RuleViolation(BaseModel):
    model_config = ConfigDict(extra="ignore")

    rule_id: str
    rule_title: str
    severity: Literal["CRITICAL", "WARNING"]
    field_path: str
    expected_value: str
    actual_value: str
    financial_impact_inr: MoneyDecimal = Field(default=Decimal("0.00"))
    legal_excerpt: str


class ViolationExplanation(BaseModel):
    model_config = ConfigDict(extra="ignore")

    rule_id: str
    summary: str
    clerk_action: str


class GroundedExplanation(BaseModel):
    model_config = ConfigDict(extra="ignore")

    verdict: Literal["SAFE_TO_FILE", "FIX_REQUIRED", "ESCALATE_TO_CA"]
    executive_summary: str
    violation_explanations: list[ViolationExplanation] = Field(default_factory=list)
    cited_rule_ids: list[str] = Field(default_factory=list)
    vendor_dispute_message: str = ""


class TokenUsage(BaseModel):
    model_config = ConfigDict(extra="ignore")

    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    model: str = "gemini-4-hydrogen"


class AuditResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    audit_id: str
    created_at: str = ""
    source_filename: str = ""
    source_type: str = "upload"
    invoice: ExtractedInvoice
    violations: list[RuleViolation]
    explanation: GroundedExplanation
    latency_ms: int
    token_usage: TokenUsage
    model_used: str = Field(default="Rule Engine Verified")
    estimated_cost_usd: float
    is_grounded_verified: bool
