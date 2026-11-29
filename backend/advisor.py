"""Grounded compliance explanation & vendor dispute drafting with zero-crash fallback."""

from __future__ import annotations

import json
from decimal import Decimal

from pydantic import BaseModel, Field

from backend.config import (
    ADVISOR_THINKING_LEVEL,
    LedgerGuardLLMError,
    call_gemini_with_fallback,
    get_gemini_api_key,
)
from backend.schemas import (
    ExtractedInvoice,
    GroundedExplanation,
    RuleViolation,
    TokenUsage,
    ViolationExplanation,
)

DETERMINISTIC_FALLBACK_MODEL_LABEL = "Deterministic Grounded Fallback (LLM High Demand)"
RULE_ENGINE_VERIFIED_LABEL = "Rule Engine Verified"


class _LLMGroundedDraft(BaseModel):
    executive_summary: str = Field(..., description="Concise 2-3 sentence summary for the billing clerk")
    violation_explanations: list[ViolationExplanation] = Field(default_factory=list)
    cited_rule_ids: list[str] = Field(default_factory=list)
    vendor_dispute_message: str = Field(
        ...,
        description="Polite, firm B2B correction notice citing exact rule IDs and INR discrepancies",
    )


def determine_verdict(violations: list[RuleViolation]) -> str:
    """Deterministic escalation policy — never delegated to LLM judgment."""
    if not violations:
        return "SAFE_TO_FILE"
    critical = [v for v in violations if v.severity == "CRITICAL"]
    escalate_rules = {"GST-R01", "GST-R02", "GST-R10"}
    if len(violations) >= 2 or any(v.rule_id in escalate_rules for v in critical):
        return "ESCALATE_TO_CA"
    return "FIX_REQUIRED"


def enforce_citation_grounding(
    draft: _LLMGroundedDraft,
    violations: list[RuleViolation],
) -> tuple[GroundedExplanation, bool]:
    """Verify every cited_rule_id against retrieved SQLite violations (0% hallucinated citations)."""
    allowed_ids = {v.rule_id for v in violations}
    ordered_allowed = list(dict.fromkeys(v.rule_id for v in violations))

    raw_cited = [rid.strip().upper() for rid in draft.cited_rule_ids if rid and rid.strip()]
    unverified_cited = [rid for rid in raw_cited if rid not in allowed_ids]
    verified_cited = list(dict.fromkeys(rid for rid in raw_cited if rid in allowed_ids))

    raw_explanations = draft.violation_explanations or []
    unverified_exp_ids = [
        exp.rule_id.strip().upper()
        for exp in raw_explanations
        if exp.rule_id.strip().upper() not in allowed_ids
    ]
    verified_explanations = [
        ViolationExplanation(
            rule_id=exp.rule_id.strip().upper(),
            summary=exp.summary.strip(),
            clerk_action=exp.clerk_action.strip(),
        )
        for exp in raw_explanations
        if exp.rule_id.strip().upper() in allowed_ids
    ]

    explained_ids = {e.rule_id for e in verified_explanations}
    for v in violations:
        if v.rule_id not in explained_ids:
            verified_explanations.append(
                ViolationExplanation(
                    rule_id=v.rule_id,
                    summary=f"{v.rule_title}: expected {v.expected_value}, found {v.actual_value}.",
                    clerk_action="Request revised tax invoice / credit-debit note from vendor before GSTR-2B filing.",
                )
            )
            explained_ids.add(v.rule_id)

    for rid in ordered_allowed:
        if rid not in verified_cited:
            verified_cited.append(rid)

    is_grounded_verified = (len(unverified_cited) == 0) and (len(unverified_exp_ids) == 0)
    verdict = determine_verdict(violations)

    return (
        GroundedExplanation(
            verdict=verdict,  # type: ignore[arg-type]
            executive_summary=draft.executive_summary.strip(),
            violation_explanations=verified_explanations,
            cited_rule_ids=verified_cited,
            vendor_dispute_message=draft.vendor_dispute_message.strip(),
        ),
        is_grounded_verified,
    )


def build_deterministic_grounded_draft(
    invoice: ExtractedInvoice, violations: list[RuleViolation]
) -> _LLMGroundedDraft:
    """Construct a clean grounded explanation & vendor dispute letter directly from SQLite violations."""
    total_risk = sum((Decimal(str(v.financial_impact_inr)) for v in violations), Decimal("0.00"))
    rule_ids = list(dict.fromkeys(v.rule_id for v in violations))
    explanations = [
        ViolationExplanation(
            rule_id=v.rule_id,
            summary=(
                f"[{v.rule_id}] {v.rule_title} on {v.field_path}: "
                f"expected {v.expected_value}, billed {v.actual_value} (exposure ₹{v.financial_impact_inr:.2f})."
            ),
            clerk_action=(
                f"Hold ITC claim of ₹{v.financial_impact_inr:.2f} and obtain a corrected tax invoice "
                f"from {invoice.supplier_name or 'the supplier'}."
            ),
        )
        for v in violations
    ]
    bullet_lines = "\n".join(
        f"- [{v.rule_id}] {v.rule_title}: Expected {v.expected_value}; "
        f"Billed {v.actual_value} (ITC Impact: ₹{v.financial_impact_inr:.2f})"
        for v in violations
    )
    dispute = (
        f"Subject: GST Compliance Correction Required - Invoice {invoice.invoice_number}\n\n"
        f"Dear {invoice.supplier_name or 'Accounts Team'},\n\n"
        f"During our pre-GSTR-2B compliance audit of Invoice {invoice.invoice_number} "
        f"(dated {invoice.invoice_date}), LedgerGuard flagged {len(violations)} statutory discrepancy(ies) "
        f"representing ₹{total_risk:.2f} in Input Tax Credit risk:\n\n"
        f"{bullet_lines}\n\n"
        f"Please issue a revised GST-compliant tax invoice or credit/debit note before month-end filing.\n\n"
        f"Regards,\nAccounts Payable Compliance Desk"
    )
    return _LLMGroundedDraft(
        executive_summary=(
            f"Detected {len(violations)} GST compliance issue(s) ({', '.join(rule_ids)}) "
            f"with total financial exposure of ₹{total_risk:.2f}. Hold payout/ITC claim until rectified."
        ),
        violation_explanations=explanations,
        cited_rule_ids=rule_ids,
        vendor_dispute_message=dispute,
    )


def generate_grounded_report(
    invoice: ExtractedInvoice,
    violations: list[RuleViolation],
    mock: bool = False,
) -> tuple[GroundedExplanation, TokenUsage, bool]:
    """Generate a grounded explanation & vendor dispute notice strictly from SQLite violations."""
    if not violations:
        return (
            GroundedExplanation(
                verdict="SAFE_TO_FILE",
                executive_summary=(
                    f"Invoice {invoice.invoice_number} from {invoice.supplier_name} passed all 12 deterministic "
                    f"GST, HSN slab, tax routing, and Decimal arithmetic checks. Safe for GSTR-2B ITC filing."
                ),
                violation_explanations=[],
                cited_rule_ids=[],
                vendor_dispute_message=(
                    f"No discrepancies detected on Invoice {invoice.invoice_number}. Cleared for AP payout and ITC claim."
                ),
            ),
            TokenUsage(input_tokens=0, output_tokens=0, total_tokens=0, model=RULE_ENGINE_VERIFIED_LABEL),
            True,
        )

    if mock:
        draft = build_deterministic_grounded_draft(invoice, violations)
        explanation, verified = enforce_citation_grounding(draft, violations)
        return explanation, TokenUsage(input_tokens=180, output_tokens=140, total_tokens=320, model="mock"), verified

    api_key = get_gemini_api_key()
    allowed_ids = [v.rule_id for v in violations]
    prompt = (
        "You are LedgerGuard's GST Compliance Advisor assisting a non-CA billing clerk.\n"
        "STRICT GROUNDING RULES:\n"
        f"1. You may ONLY cite rule IDs from this exact failed list: {allowed_ids}.\n"
        "2. Do NOT invent any other rule ID, section number, or calculation not present in the JSON below.\n"
        "3. Draft a clear executive summary, one plain-English explanation + clerk action per failed rule, "
        "and a polite, crisp vendor dispute message ready to send via Email/WhatsApp.\n\n"
        f"INVOICE JSON:\n{invoice.model_dump_json(indent=2)}\n\n"
        f"FAILED SQLITE RULE ROWS:\n{json.dumps([v.model_dump(mode='json') for v in violations], indent=2)}"
    )

    try:
        draft, usage_dict, _ = call_gemini_with_fallback(
            api_key=api_key,
            contents=prompt,
            response_schema=_LLMGroundedDraft,
            thinking_level=ADVISOR_THINKING_LEVEL,
        )
        explanation, verified = enforce_citation_grounding(draft, violations)
        return explanation, TokenUsage(**usage_dict), verified
    except LedgerGuardLLMError as exc:
        if exc.code in {"LLM_UNAVAILABLE_503", "RATE_LIMIT_429", "LLM_REQUEST_FAILED"}:
            # Zero-Crash Deterministic Safety Net: never return 500/503 when SQLite rules already succeeded
            draft = build_deterministic_grounded_draft(invoice, violations)
            explanation, verified = enforce_citation_grounding(draft, violations)
            return (
                explanation,
                TokenUsage(
                    input_tokens=0,
                    output_tokens=0,
                    total_tokens=0,
                    model=DETERMINISTIC_FALLBACK_MODEL_LABEL,
                ),
                verified,
            )
        raise
