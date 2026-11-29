"""Unit tests covering GST-R01 through GST-R12, Decimal precision, and grounding guardrails."""

from __future__ import annotations

import os
import sqlite3
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pytest

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from backend.advisor import _LLMGroundedDraft, enforce_citation_grounding, generate_grounded_report
from backend.config import GST_STATE_CODES, LedgerGuardLLMError
from backend.database import init_db
from backend.rule_engine import (
    compute_gstin_check_digit,
    run_deterministic_audit,
    validate_gstin_format,
)
from backend.schemas import ExtractedInvoice, InvoiceLineItem, ViolationExplanation
from backend.seed_data import make_gstin, seed_database


@pytest.fixture()
def db_conn(tmp_path: Path) -> sqlite3.Connection:
    conn = init_db(tmp_path / "test_ledgerguard.db")
    seed_database(conn)
    yield conn
    conn.close()


def _clean_intra_invoice(days_ago: int = 3) -> ExtractedInvoice:
    sup = make_gstin("27", "AABCU9603R")
    buy = make_gstin("27", "AAACH7409R")
    d = (date.today() - timedelta(days=days_ago)).isoformat()
    return ExtractedInvoice(
        invoice_number="INV-TEST-001",
        invoice_date=d,
        supplier_name="Apex Infotech Pvt Ltd",
        supplier_gstin=sup,
        buyer_gstin=buy,
        place_of_supply="27-Maharashtra",
        line_items=[
            InvoiceLineItem(
                description="Laptops",
                hsn_code="847130",
                qty=Decimal("2"),
                unit_price=Decimal("50000.00"),
                taxable_value=Decimal("100000.00"),
                cgst_rate=Decimal("9"),
                sgst_rate=Decimal("9"),
                igst_rate=Decimal("0"),
                tax_amount=Decimal("18000.00"),
                line_total=Decimal("118000.00"),
            )
        ],
        subtotal=Decimal("100000.00"),
        total_tax=Decimal("18000.00"),
        grand_total=Decimal("118000.00"),
        extraction_confidence=0.98,
    )


def test_state_codes_count():
    assert len(GST_STATE_CODES) == 37


def test_clean_invoice_zero_violations(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    violations = run_deterministic_audit(inv, db_conn)
    assert violations == []
    exp, _, verified = generate_grounded_report(inv, violations, mock=False)
    assert exp.verdict == "SAFE_TO_FILE"
    assert verified is True


def test_gst_r01_invalid_supplier_gstin_checksum_and_state(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    bad_check = "A" if inv.supplier_gstin[-1] != "A" else "B"
    inv.supplier_gstin = inv.supplier_gstin[:-1] + bad_check
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R01" for v in viols)

    inv2 = _clean_intra_invoice()
    inv2.supplier_gstin = "99AABCU9603R1Z" + compute_gstin_check_digit("99AABCU9603R1Z")
    ok, _ = validate_gstin_format(inv2.supplier_gstin)
    assert not ok
    viols2 = run_deterministic_audit(inv2, db_conn)
    assert any(v.rule_id == "GST-R01" for v in viols2)


def test_gst_r02_invalid_buyer_gstin(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.buyer_gstin = "INVALID123"
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R02" for v in viols)


def test_gst_r03_interstate_vs_intrastate_routing(db_conn: sqlite3.Connection):
    # Inter-state (29 -> 27) erroneously billed CGST+SGST
    inv = _clean_intra_invoice()
    inv.supplier_gstin = make_gstin("29", "AAACK8421B")
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R03" for v in viols)

    # Intra-state (27 -> 27) erroneously billed IGST
    inv_intra = _clean_intra_invoice()
    inv_intra.line_items[0].cgst_rate = Decimal("0")
    inv_intra.line_items[0].sgst_rate = Decimal("0")
    inv_intra.line_items[0].igst_rate = Decimal("18")
    viols_intra = run_deterministic_audit(inv_intra, db_conn)
    assert any(v.rule_id == "GST-R03" for v in viols_intra)


def test_gst_r04_hsn_slab_mismatch(db_conn: sqlite3.Connection):
    # 481910 corrugated cartons official slab is 12%, billed at 18%
    inv = _clean_intra_invoice()
    inv.line_items[0] = InvoiceLineItem(
        description="Corrugated Cartons",
        hsn_code="481910",
        qty=Decimal("100"),
        unit_price=Decimal("100.00"),
        taxable_value=Decimal("10000.00"),
        cgst_rate=Decimal("9"),
        sgst_rate=Decimal("9"),
        igst_rate=Decimal("0"),
        tax_amount=Decimal("1800.00"),
        line_total=Decimal("11800.00"),
    )
    inv.subtotal = Decimal("10000.00")
    inv.total_tax = Decimal("1800.00")
    inv.grand_total = Decimal("11800.00")
    viols = run_deterministic_audit(inv, db_conn)
    r04 = [v for v in viols if v.rule_id == "GST-R04"]
    assert len(r04) == 1
    assert Decimal(str(r04[0].financial_impact_inr)) == Decimal("600.00")


def test_gst_r05_missing_or_unknown_hsn(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.line_items[0].hsn_code = ""
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R05" for v in viols)


def test_gst_r06_line_item_decimal_math(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.line_items[0].tax_amount = Decimal("18120.00")
    inv.line_items[0].line_total = Decimal("118120.00")
    inv.total_tax = Decimal("18120.00")
    inv.grand_total = Decimal("118120.00")
    viols = run_deterministic_audit(inv, db_conn)
    r06 = [v for v in viols if v.rule_id == "GST-R06"]
    assert len(r06) == 1
    assert Decimal(str(r06[0].financial_impact_inr)) == Decimal("120.00")


def test_gst_r07_grand_total_drift(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.grand_total = Decimal("118120.00")
    viols = run_deterministic_audit(inv, db_conn)
    r07 = [v for v in viols if v.rule_id == "GST-R07"]
    assert len(r07) == 1
    assert Decimal(str(r07[0].financial_impact_inr)) == Decimal("120.00")


def test_gst_r08_mandatory_fields(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.invoice_number = ""
    inv.supplier_name = ""
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R08" for v in viols)


def test_gst_r09_date_validity_and_staleness(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.invoice_date = "2022-01-10"
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R09" for v in viols)

    inv_future = _clean_intra_invoice()
    inv_future.invoice_date = (date.today() + timedelta(days=10)).isoformat()
    viols_future = run_deterministic_audit(inv_future, db_conn)
    assert any(v.rule_id == "GST-R09" for v in viols_future)


def test_gst_r10_duplicate_invoice_detection(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    db_conn.execute(
        """
        INSERT INTO audit_logs (
            audit_id, created_at, source_filename, source_type, invoice_number, invoice_date,
            supplier_name, supplier_gstin, buyer_gstin, grand_total, verdict, total_risk_inr,
            violations_json, invoice_json, explanation_json, latency_ms, token_usage_json,
            estimated_cost_usd, is_grounded_verified
        ) VALUES ('AUD-PREV1', '2026-11-01', 'prev.pdf', 'upload', ?, ?, ?, ?, ?, '118000',
                  'SAFE_TO_FILE', '0.00', '[]', '{}', '{}', 10, '{}', 0.0, 1)
        """,
        (inv.invoice_number, inv.invoice_date, inv.supplier_name, inv.supplier_gstin, inv.buyer_gstin),
    )
    db_conn.commit()
    viols = run_deterministic_audit(inv, db_conn, current_audit_id="AUD-NEW2")
    assert any(v.rule_id == "GST-R10" for v in viols)


def test_gst_r11_blocked_itc_and_rcm(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.line_items[0] = InvoiceLineItem(
        description="Corporate Outdoor Catering",
        hsn_code="996331",
        qty=Decimal("1"),
        unit_price=Decimal("20000.00"),
        taxable_value=Decimal("20000.00"),
        cgst_rate=Decimal("2.5"),
        sgst_rate=Decimal("2.5"),
        igst_rate=Decimal("0"),
        tax_amount=Decimal("1000.00"),
        line_total=Decimal("21000.00"),
    )
    inv.subtotal = Decimal("20000.00")
    inv.total_tax = Decimal("1000.00")
    inv.grand_total = Decimal("21000.00")
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R11" for v in viols)


def test_gst_r12_low_confidence_escalation(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.extraction_confidence = 0.62
    viols = run_deterministic_audit(inv, db_conn)
    assert any(v.rule_id == "GST-R12" for v in viols)


def test_citation_grounding_strips_hallucinated_rules(db_conn: sqlite3.Connection):
    inv = _clean_intra_invoice()
    inv.grand_total = Decimal("118120.00")
    viols = run_deterministic_audit(inv, db_conn)
    assert [v.rule_id for v in viols] == ["GST-R07"]

    fake_llm_draft = _LLMGroundedDraft(
        executive_summary="Summary with hallucinated citation.",
        violation_explanations=[
            ViolationExplanation(rule_id="GST-R07", summary="Real violation", clerk_action="Fix total"),
            ViolationExplanation(rule_id="GST-R99", summary="Hallucinated rule", clerk_action="Ignore"),
        ],
        cited_rule_ids=["GST-R07", "GST-R99", "GST-FAKE"],
        vendor_dispute_message="Please fix invoice.",
    )
    grounded, is_verified = enforce_citation_grounding(fake_llm_draft, viols)
    assert is_verified is False
    assert grounded.cited_rule_ids == ["GST-R07"]
    assert all(e.rule_id == "GST-R07" for e in grounded.violation_explanations)


def test_missing_api_key_raises_structured_error(monkeypatch, db_conn: sqlite3.Connection):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    # Prevent load_dotenv from re-populating if local .env exists
    monkeypatch.setattr("backend.config.load_dotenv", lambda *a, **kw: False)
    inv = _clean_intra_invoice()
    inv.grand_total = Decimal("118120.00")
    viols = run_deterministic_audit(inv, db_conn)
    with pytest.raises(LedgerGuardLLMError) as exc_info:
        generate_grounded_report(inv, viols, mock=False)
    assert exc_info.value.code == "MISSING_GEMINI_API_KEY"


def test_model_fallback_chain_advances_on_503_and_429(monkeypatch):
    from backend.config import MODEL_FALLBACK_CHAIN, call_gemini_with_fallback
    from pydantic import BaseModel

    class DummyResp(BaseModel):
        ok: bool

    calls: list[str] = []

    class FakeModels:
        def generate_content(self, *, model, contents, config):
            calls.append(model)
            if model == MODEL_FALLBACK_CHAIN[0]:
                raise RuntimeError("503 UNAVAILABLE: overloaded")
            if model == MODEL_FALLBACK_CHAIN[1]:
                raise RuntimeError("429 RESOURCE_EXHAUSTED")
            return type(
                "Resp",
                (),
                {
                    "parsed": DummyResp(ok=True),
                    "text": '{"ok": true}',
                    "usage_metadata": type(
                        "Meta", (), {"prompt_token_count": 10, "candidates_token_count": 5, "total_token_count": 15}
                    )(),
                },
            )()

    monkeypatch.setattr("backend.config.time.sleep", lambda *_: None)
    monkeypatch.setattr("backend.config.genai.Client", lambda api_key: type("C", (), {"models": FakeModels()})())

    parsed, usage, model_used = call_gemini_with_fallback(
        api_key="test-key",
        contents="ping",
        response_schema=DummyResp,
        thinking_level="low",
    )
    assert parsed.ok is True
    assert model_used == MODEL_FALLBACK_CHAIN[2]
    assert usage["total_tokens"] == 15
    # Retried once on model 0 (2 calls) + once on model 1 (2 calls) + succeeded on model 2 (1 call)
    assert calls == [
        MODEL_FALLBACK_CHAIN[0],
        MODEL_FALLBACK_CHAIN[0],
        MODEL_FALLBACK_CHAIN[1],
        MODEL_FALLBACK_CHAIN[1],
        MODEL_FALLBACK_CHAIN[2],
    ]


def test_advisor_zero_crash_deterministic_fallback_on_all_503(monkeypatch, db_conn: sqlite3.Connection):
    from backend.advisor import DETERMINISTIC_FALLBACK_MODEL_LABEL

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr("backend.config.load_dotenv", lambda *a, **kw: False)

    def always_503(**kwargs):
        raise LedgerGuardLLMError("LLM_UNAVAILABLE_503", "All models overloaded", status_code=503)

    monkeypatch.setattr("backend.advisor.call_gemini_with_fallback", always_503)

    inv = _clean_intra_invoice()
    inv.grand_total = Decimal("118120.00")
    viols = run_deterministic_audit(inv, db_conn)
    exp, usage, verified = generate_grounded_report(inv, viols, mock=False)
    assert exp.verdict == "FIX_REQUIRED"
    assert exp.cited_rule_ids == ["GST-R07"]
    assert verified is True
    assert usage.total_tokens == 0
    assert usage.model == DETERMINISTIC_FALLBACK_MODEL_LABEL
