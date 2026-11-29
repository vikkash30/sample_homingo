"""FastAPI server for LedgerGuard GST & Supplier Invoice Compliance Workstation."""

from __future__ import annotations

import csv
import io
import json
import sys
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

from backend.advisor import generate_grounded_report
from backend.config import DEFAULT_MODEL, FALLBACK_MODEL, SAMPLE_PDF_DIR, LedgerGuardLLMError, estimate_cost_usd
from backend.database import get_connection, init_db
from backend.eval_runner import run_evaluation
from backend.extractor import extract_invoice_from_file
from backend.rule_engine import money_round, run_deterministic_audit, to_decimal
from backend.schemas import AuditResponse, ExtractedInvoice, GroundedExplanation, RuleViolation, TokenUsage
from backend.seed_data import generate_all, get_sample_scenarios

app = FastAPI(title="LedgerGuard Compliance API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _on_startup() -> None:
    conn = init_db()
    rules_count = conn.execute("SELECT COUNT(*) FROM gst_rules").fetchone()[0]
    hsn_count = conn.execute("SELECT COUNT(*) FROM hsn_master").fetchone()[0]
    conn.close()
    if rules_count < 12 or hsn_count < 35 or not SAMPLE_PDF_DIR.exists():
        generate_all()


@app.exception_handler(LedgerGuardLLMError)
async def _llm_error_handler(_, exc: LedgerGuardLLMError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content=exc.to_dict())


def _persist_audit(
    audit: AuditResponse,
    source_filename: str,
    source_type: str,
) -> None:
    conn = get_connection()
    try:
        total_risk = sum(
            (to_decimal(v.financial_impact_inr) for v in audit.violations),
            Decimal("0.00"),
        )
        conn.execute(
            """
            INSERT INTO audit_logs (
                audit_id, created_at, source_filename, source_type, invoice_number, invoice_date,
                supplier_name, supplier_gstin, buyer_gstin, grand_total, verdict, total_risk_inr,
                violations_json, invoice_json, explanation_json, latency_ms, token_usage_json,
                estimated_cost_usd, is_grounded_verified
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                audit.audit_id,
                audit.created_at,
                source_filename,
                source_type,
                audit.invoice.invoice_number,
                audit.invoice.invoice_date,
                audit.invoice.supplier_name,
                audit.invoice.supplier_gstin,
                audit.invoice.buyer_gstin,
                str(money_round(to_decimal(audit.invoice.grand_total))),
                audit.explanation.verdict,
                str(money_round(total_risk)),
                json.dumps([v.model_dump(mode="json") for v in audit.violations]),
                audit.invoice.model_dump_json(),
                audit.explanation.model_dump_json(),
                audit.latency_ms,
                audit.token_usage.model_dump_json(),
                audit.estimated_cost_usd,
                1 if audit.is_grounded_verified else 0,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def _execute_audit_pipeline(
    invoice: ExtractedInvoice,
    source_filename: str,
    source_type: str,
    extract_usage: TokenUsage | None = None,
    t0: float | None = None,
) -> AuditResponse:
    start = t0 if t0 is not None else time.perf_counter()
    audit_id = f"AUD-{uuid.uuid4().hex[:8].upper()}"
    conn = get_connection()
    try:
        violations = run_deterministic_audit(invoice, conn, current_audit_id=audit_id)
    finally:
        conn.close()

    explanation, adv_usage, is_grounded = generate_grounded_report(invoice, violations, mock=False)
    elapsed_ms = max(1, int((time.perf_counter() - start) * 1000))

    in_tok = (extract_usage.input_tokens if extract_usage else 0) + adv_usage.input_tokens
    out_tok = (extract_usage.output_tokens if extract_usage else 0) + adv_usage.output_tokens
    tot_tok = in_tok + out_tok
    if adv_usage.total_tokens > 0:
        active_model = adv_usage.model
    elif extract_usage and extract_usage.total_tokens > 0:
        active_model = extract_usage.model
    else:
        active_model = adv_usage.model

    combined_usage = TokenUsage(
        input_tokens=in_tok,
        output_tokens=out_tok,
        total_tokens=tot_tok,
        model=active_model,
    )
    cost = estimate_cost_usd(active_model, in_tok, out_tok)

    audit = AuditResponse(
        audit_id=audit_id,
        created_at=datetime.now(timezone.utc).isoformat(),
        source_filename=source_filename,
        source_type=source_type,
        invoice=invoice,
        violations=violations,
        explanation=explanation,
        latency_ms=elapsed_ms,
        token_usage=combined_usage,
        model_used=active_model,
        estimated_cost_usd=cost,
        is_grounded_verified=is_grounded,
    )
    _persist_audit(audit, source_filename, source_type)
    return audit


@app.get("/api/health")
def health() -> dict:
    conn = get_connection()
    try:
        rules_count = conn.execute("SELECT COUNT(*) FROM gst_rules").fetchone()[0]
        hsn_count = conn.execute("SELECT COUNT(*) FROM hsn_master").fetchone()[0]
        audits_count = conn.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
    finally:
        conn.close()
    return {
        "status": "ok",
        "service": "LedgerGuard",
        "primary_model": DEFAULT_MODEL,
        "fallback_model": FALLBACK_MODEL,
        "rules_count": rules_count,
        "hsn_count": hsn_count,
        "audits_count": audits_count,
    }


@app.get("/api/samples")
def list_samples() -> dict:
    scenarios = get_sample_scenarios()
    items = [
        {
            "sample_id": s["sample_id"],
            "title": s["title"],
            "category": s["category"],
            "subtitle": s["subtitle"],
            "filename": s["filename"],
            "expected_verdict": s["expected_verdict"],
            "pdf_url": f"/api/samples/{s['sample_id']}/pdf",
        }
        for s in scenarios
    ]
    return {"samples": items}


@app.get("/api/samples/{sample_id}/pdf")
def download_sample_pdf(sample_id: str) -> FileResponse:
    scenarios = {s["sample_id"]: s for s in get_sample_scenarios()}
    if sample_id not in scenarios:
        raise HTTPException(status_code=404, detail=f"Sample '{sample_id}' not found")
    pdf_path = SAMPLE_PDF_DIR / scenarios[sample_id]["filename"]
    if not pdf_path.exists():
        generate_all()
    return FileResponse(path=str(pdf_path), media_type="application/pdf", filename=scenarios[sample_id]["filename"])


@app.post("/api/audit/sample/{sample_id}", response_model=AuditResponse)
def audit_sample(sample_id: str) -> AuditResponse:
    scenarios = {s["sample_id"]: s for s in get_sample_scenarios()}
    if sample_id not in scenarios:
        raise HTTPException(status_code=404, detail=f"Sample '{sample_id}' not found")
    sc = scenarios[sample_id]
    t0 = time.perf_counter()
    inv = ExtractedInvoice.model_validate(sc["invoice"])
    return _execute_audit_pipeline(
        invoice=inv,
        source_filename=sc["filename"],
        source_type="sample",
        t0=t0,
    )


@app.post("/api/audit/upload", response_model=AuditResponse)
async def audit_upload(file: UploadFile = File(...)) -> AuditResponse:
    t0 = time.perf_counter()
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    filename = file.filename or "invoice.pdf"
    invoice, extract_usage = extract_invoice_from_file(file_bytes, filename, mock=False)
    return _execute_audit_pipeline(
        invoice=invoice,
        source_filename=filename,
        source_type="upload",
        extract_usage=extract_usage,
        t0=t0,
    )


@app.get("/api/audits")
def list_audits(limit: int = Query(50, ge=1, le=200)) -> dict:
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT audit_id, created_at, source_filename, source_type, invoice_number,
                   invoice_date, supplier_name, supplier_gstin, grand_total, verdict,
                   total_risk_inr, latency_ms, estimated_cost_usd, is_grounded_verified,
                   violations_json
            FROM audit_logs
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        audits = []
        for r in rows:
            d = dict(r)
            viols = json.loads(d.pop("violations_json", "[]"))
            d["violations_count"] = len(viols)
            d["grand_total"] = float(d["grand_total"])
            d["total_risk_inr"] = float(d["total_risk_inr"])
            d["is_grounded_verified"] = bool(d["is_grounded_verified"])
            audits.append(d)
        return {"audits": audits}
    finally:
        conn.close()


@app.get("/api/audits/{audit_id}", response_model=AuditResponse)
def get_audit(audit_id: str) -> AuditResponse:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM audit_logs WHERE audit_id = ?", (audit_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Audit '{audit_id}' not found")
        token_usage = TokenUsage.model_validate_json(row["token_usage_json"])
        return AuditResponse(
            audit_id=row["audit_id"],
            created_at=row["created_at"],
            source_filename=row["source_filename"],
            source_type=row["source_type"],
            invoice=ExtractedInvoice.model_validate_json(row["invoice_json"]),
            violations=[RuleViolation.model_validate(v) for v in json.loads(row["violations_json"])],
            explanation=GroundedExplanation.model_validate_json(row["explanation_json"]),
            latency_ms=row["latency_ms"],
            token_usage=token_usage,
            model_used=token_usage.model,
            estimated_cost_usd=row["estimated_cost_usd"],
            is_grounded_verified=bool(row["is_grounded_verified"]),
        )
    finally:
        conn.close()


@app.get("/api/audits/{audit_id}/export.csv")
def export_audit_csv(audit_id: str) -> StreamingResponse:
    audit = get_audit(audit_id)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "audit_id",
            "verdict",
            "invoice_number",
            "invoice_date",
            "supplier_name",
            "supplier_gstin",
            "buyer_gstin",
            "place_of_supply",
            "line_index",
            "description",
            "hsn_code",
            "qty",
            "unit_price",
            "taxable_value",
            "cgst_rate",
            "sgst_rate",
            "igst_rate",
            "tax_amount",
            "line_total",
            "flagged_rules",
        ]
    )
    for idx, item in enumerate(audit.invoice.line_items):
        line_rules = [
            v.rule_id
            for v in audit.violations
            if f"line_items[{idx}]" in v.field_path or not v.field_path.startswith("line_items")
        ]
        writer.writerow(
            [
                audit.audit_id,
                audit.explanation.verdict,
                audit.invoice.invoice_number,
                audit.invoice.invoice_date,
                audit.invoice.supplier_name,
                audit.invoice.supplier_gstin,
                audit.invoice.buyer_gstin,
                audit.invoice.place_of_supply,
                idx + 1,
                item.description,
                item.hsn_code,
                item.qty,
                item.unit_price,
                item.taxable_value,
                item.cgst_rate,
                item.sgst_rate,
                item.igst_rate,
                item.tax_amount,
                item.line_total,
                ";".join(dict.fromkeys(line_rules)),
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{audit.audit_id}.csv"'},
    )


@app.get("/api/rules")
def get_rules() -> dict:
    conn = get_connection()
    try:
        rules = [dict(r) for r in conn.execute("SELECT * FROM gst_rules ORDER BY rule_id").fetchall()]
        hsn_master = [dict(r) for r in conn.execute("SELECT * FROM hsn_master ORDER BY hsn_code").fetchall()]
        for h in hsn_master:
            h["itc_eligible"] = bool(h["itc_eligible"])
        return {"gst_rules": rules, "hsn_master": hsn_master}
    finally:
        conn.close()


@app.get("/api/eval/latest")
def get_latest_eval() -> dict:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM eval_runs ORDER BY created_at DESC LIMIT 1").fetchone()
    finally:
        conn.close()

    if not row:
        return run_evaluation(deterministic_only=True, persist=True)

    return {
        "run_id": row["run_id"],
        "created_at": row["created_at"],
        "mode": row["mode"],
        "total_cases": row["total_cases"],
        "precision": row["precision"],
        "recall": row["recall"],
        "f1_score": row["f1_score"],
        "error_detection_accuracy": row["error_detection_accuracy"],
        "exact_citation_accuracy": row["exact_citation_accuracy"],
        "hallucination_rate": row["hallucination_rate"],
        "avg_latency_ms": row["avg_latency_ms"],
        "total_cost_usd": row["total_cost_usd"],
        "avg_cost_per_invoice_usd": row["avg_cost_per_invoice_usd"],
        "category_breakdown": json.loads(row["category_breakdown_json"]),
        "results": json.loads(row["results_json"]),
    }


@app.post("/api/eval/run")
def trigger_eval(mode: str = Query("deterministic", pattern="^(deterministic|full)$")) -> dict:
    return run_evaluation(deterministic_only=(mode == "deterministic"), persist=True)
