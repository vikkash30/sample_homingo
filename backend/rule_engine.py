"""Pure Python deterministic GST & HSN compliance rule engine (Decimal-only)."""

from __future__ import annotations

import re
import sqlite3
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from backend.config import GST_STATE_CODES, STATE_NAME_TO_CODE
from backend.schemas import ExtractedInvoice, RuleViolation

GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
GSTIN_REGEX = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$")
INVOICE_NO_REGEX = re.compile(r"^[A-Za-z0-9/\-]{1,16}$")

TWO_PLACES = Decimal("0.01")
MATH_TOLERANCE = Decimal("0.10")
ROUNDING_TOLERANCE = Decimal("0.50")


def to_decimal(val: object, default: str = "0") -> Decimal:
    """Safely convert any numeric value into exact Decimal without float drift."""
    if isinstance(val, Decimal):
        return val
    try:
        return Decimal(str(val).strip())
    except (InvalidOperation, ValueError, TypeError):
        return Decimal(default)


def money_round(val: Decimal) -> Decimal:
    return val.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def compute_gstin_check_digit(gstin_prefix_14: str) -> str:
    """Compute official GSTN mod-36 check digit for the first 14 characters of a GSTIN."""
    s = gstin_prefix_14.strip().upper()
    if len(s) != 14:
        raise ValueError("GSTIN prefix must be exactly 14 characters")
    total = 0
    for idx, ch in enumerate(s):
        code_point = GSTIN_CHARS.index(ch)
        factor = 2 if idx % 2 == 1 else 1
        product = code_point * factor
        total += (product // 36) + (product % 36)
    check_val = (36 - (total % 36)) % 36
    return GSTIN_CHARS[check_val]


def validate_gstin_format(gstin: str) -> tuple[bool, str]:
    """Validate Indian GSTIN regex, 37-state prefix, and mod-36 checksum."""
    cleaned = (gstin or "").strip().upper()
    if not cleaned:
        return False, "GSTIN is missing"
    if not GSTIN_REGEX.match(cleaned):
        return False, f"Invalid 15-character GSTIN pattern: '{cleaned}'"
    state_code = cleaned[:2]
    if state_code not in GST_STATE_CODES:
        return False, f"Unknown GST state/UT code '{state_code}'"
    expected_check = compute_gstin_check_digit(cleaned[:14])
    if cleaned[14] != expected_check:
        return (
            False,
            f"Invalid GSTIN check digit (expected '{expected_check}', got '{cleaned[14]}')",
        )
    return True, state_code


def resolve_state_code(place_of_supply: str, fallback_gstin: str = "") -> str | None:
    """Resolve a Place of Supply string (name or 2-digit code) to a valid 2-digit GST state code."""
    raw = (place_of_supply or "").strip()
    if raw:
        # Match leading 2 digits like "27-Maharashtra" or "27"
        m = re.match(r"^(\d{2})\b", raw)
        if m and m.group(1) in GST_STATE_CODES:
            return m.group(1)
        m_paren = re.search(r"\((\d{2})\)", raw)
        if m_paren and m_paren.group(1) in GST_STATE_CODES:
            return m_paren.group(1)
        normalized = re.sub(r"[^a-z&\s]", " ", raw.lower()).strip()
        normalized = re.sub(r"\s+", " ", normalized)
        if normalized in STATE_NAME_TO_CODE:
            return STATE_NAME_TO_CODE[normalized]
        for name, code in STATE_NAME_TO_CODE.items():
            if name in normalized:
                return code

    fb = (fallback_gstin or "").strip().upper()
    if len(fb) >= 2 and fb[:2] in GST_STATE_CODES:
        return fb[:2]
    return None


def _load_rules_map(db_conn: sqlite3.Connection) -> dict[str, dict]:
    rows = db_conn.execute("SELECT * FROM gst_rules").fetchall()
    return {row["rule_id"]: dict(row) for row in rows}


def _make_violation(
    rules_map: dict[str, dict],
    rule_id: str,
    field_path: str,
    expected_value: str,
    actual_value: str,
    financial_impact_inr: Decimal = Decimal("0.00"),
    severity_override: str | None = None,
) -> RuleViolation:
    rule = rules_map.get(
        rule_id,
        {
            "rule_title": rule_id,
            "severity": "CRITICAL",
            "legal_excerpt": "Refer to CGST/IGST Act statutory provision.",
        },
    )
    sev = severity_override or rule["severity"]
    return RuleViolation(
        rule_id=rule_id,
        rule_title=rule["rule_title"],
        severity="CRITICAL" if sev == "CRITICAL" else "WARNING",
        field_path=field_path,
        expected_value=expected_value,
        actual_value=actual_value,
        financial_impact_inr=money_round(abs(financial_impact_inr)),
        legal_excerpt=rule["legal_excerpt"],
    )


def check_gstin_rules(invoice: ExtractedInvoice, rules_map: dict[str, dict]) -> list[RuleViolation]:
    """Check GST-R01 (Supplier GSTIN) and GST-R02 (Buyer GSTIN)."""
    violations: list[RuleViolation] = []
    ok_sup, msg_sup = validate_gstin_format(invoice.supplier_gstin)
    if not ok_sup:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R01",
                "supplier_gstin",
                "Valid 15-char GSTIN with valid state code & mod-36 check digit",
                f"{invoice.supplier_gstin or '<EMPTY>'} ({msg_sup})",
                financial_impact_inr=to_decimal(invoice.total_tax),
            )
        )

    ok_buy, msg_buy = validate_gstin_format(invoice.buyer_gstin)
    if not ok_buy:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R02",
                "buyer_gstin",
                "Valid 15-char Buyer GSTIN for B2B ITC eligibility",
                f"{invoice.buyer_gstin or '<EMPTY>'} ({msg_buy})",
                financial_impact_inr=to_decimal(invoice.total_tax),
            )
        )
    return violations


def check_tax_regime_routing(invoice: ExtractedInvoice, rules_map: dict[str, dict]) -> list[RuleViolation]:
    """Check GST-R03: Intra-state (CGST+SGST) vs Inter-state (IGST) routing."""
    violations: list[RuleViolation] = []
    sup_gstin = (invoice.supplier_gstin or "").strip().upper()
    sup_state = sup_gstin[:2] if len(sup_gstin) >= 2 and sup_gstin[:2] in GST_STATE_CODES else None
    pos_state = resolve_state_code(invoice.place_of_supply, invoice.buyer_gstin)

    if not sup_state or not pos_state:
        return violations

    is_intra = sup_state == pos_state
    sup_label = f"{sup_state} ({GST_STATE_CODES[sup_state]})"
    pos_label = f"{pos_state} ({GST_STATE_CODES[pos_state]})"

    for idx, item in enumerate(invoice.line_items):
        cgst = to_decimal(item.cgst_rate)
        sgst = to_decimal(item.sgst_rate)
        igst = to_decimal(item.igst_rate)
        tax_amt = to_decimal(item.tax_amount)
        total_rate = cgst + sgst + igst

        if total_rate == Decimal("0") and tax_amt == Decimal("0"):
            continue

        if is_intra:
            if igst > Decimal("0"):
                violations.append(
                    _make_violation(
                        rules_map,
                        "GST-R03",
                        f"line_items[{idx}].igst_rate",
                        f"CGST + SGST split (0% IGST) for intra-state supply [{sup_label} -> {pos_label}]",
                        f"IGST {igst}% charged (CGST {cgst}%, SGST {sgst}%)",
                        financial_impact_inr=tax_amt,
                    )
                )
            elif cgst != sgst:
                violations.append(
                    _make_violation(
                        rules_map,
                        "GST-R03",
                        f"line_items[{idx}].cgst_rate",
                        f"Equal CGST and SGST rates for intra-state supply [{sup_label}]",
                        f"CGST {cgst}% vs SGST {sgst}%",
                        financial_impact_inr=abs(
                            to_decimal(item.taxable_value) * (cgst - sgst) / Decimal("100")
                        ),
                    )
                )
        else:
            if cgst > Decimal("0") or sgst > Decimal("0"):
                violations.append(
                    _make_violation(
                        rules_map,
                        "GST-R03",
                        f"line_items[{idx}].cgst_rate",
                        f"IGST only (0% CGST/SGST) for inter-state supply [{sup_label} -> {pos_label}]",
                        f"CGST {cgst}% + SGST {sgst}% charged (IGST {igst}%)",
                        financial_impact_inr=tax_amt,
                    )
                )
    return violations


def check_hsn_slabs(
    invoice: ExtractedInvoice, db_conn: sqlite3.Connection, rules_map: dict[str, dict]
) -> list[RuleViolation]:
    """Check GST-R04 (HSN tax-slab accuracy), GST-R05 (Missing/Unknown HSN), and GST-R11 (Blocked ITC / RCM)."""
    violations: list[RuleViolation] = []
    hsn_rows = db_conn.execute("SELECT * FROM hsn_master").fetchall()
    hsn_map = {row["hsn_code"]: dict(row) for row in hsn_rows}

    for idx, item in enumerate(invoice.line_items):
        raw_hsn = re.sub(r"\s+", "", item.hsn_code or "")
        taxable_val = to_decimal(item.taxable_value)
        billed_rate = to_decimal(item.cgst_rate) + to_decimal(item.sgst_rate) + to_decimal(item.igst_rate)

        if not raw_hsn or len(raw_hsn) < 4 or not raw_hsn.isdigit():
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R05",
                    f"line_items[{idx}].hsn_code",
                    "Valid 4-to-8 digit numeric HSN/SAC code",
                    raw_hsn or "<MISSING>",
                    financial_impact_inr=to_decimal(item.tax_amount),
                )
            )
            continue

        hsn_record = hsn_map.get(raw_hsn)
        if not hsn_record:
            # Prefix match fallback (4-digit prefix match only if exact 6/8 digit not present)
            prefix_matches = [v for k, v in hsn_map.items() if k.startswith(raw_hsn[:4])]
            if len(raw_hsn) >= 6 and prefix_matches:
                hsn_record = prefix_matches[0]
            else:
                violations.append(
                    _make_violation(
                        rules_map,
                        "GST-R05",
                        f"line_items[{idx}].hsn_code",
                        "Registered HSN/SAC code from official GST Tariff Schedule",
                        f"{raw_hsn} (unrecognized in HSN master)",
                        financial_impact_inr=Decimal("0.00"),
                    )
                )
                continue

        official_rate = to_decimal(hsn_record["gst_rate"])
        if billed_rate != official_rate:
            expected_tax = money_round(taxable_val * official_rate / Decimal("100"))
            actual_tax = money_round(taxable_val * billed_rate / Decimal("100"))
            diff = abs(expected_tax - actual_tax)
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R04",
                    f"line_items[{idx}].gst_rate",
                    f"{official_rate}% GST (HSN {raw_hsn}: {hsn_record['description']})",
                    f"{billed_rate}% GST billed",
                    financial_impact_inr=diff,
                )
            )

        # GST-R11: ITC eligibility (Sec 17(5) blocked credits) or RCM conflict
        if int(hsn_record.get("itc_eligible", 1)) == 0:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R11",
                    f"line_items[{idx}].hsn_code",
                    f"ITC ineligible / Sec 17(5) blocked credit ({hsn_record.get('itc_notes', '')})",
                    f"HSN {raw_hsn} claimed with ₹{money_round(to_decimal(item.tax_amount))} tax",
                    financial_impact_inr=to_decimal(item.tax_amount),
                )
            )

    if invoice.is_reverse_charge and to_decimal(invoice.total_tax) > Decimal("0"):
        violations.append(
            _make_violation(
                rules_map,
                "GST-R11",
                "is_reverse_charge",
                "Supplier tax must be ₹0.00 when Reverse Charge Mechanism (RCM) applies",
                f"RCM=True with supplier-charged tax ₹{money_round(to_decimal(invoice.total_tax))}",
                financial_impact_inr=to_decimal(invoice.total_tax),
            )
        )
    return violations


def check_line_and_total_math(
    invoice: ExtractedInvoice, rules_map: dict[str, dict] | None = None
) -> list[RuleViolation]:
    """Check GST-R06 (line-item math) and GST-R07 (subtotal, total_tax, grand_total) in pure Decimal."""
    rules_map = rules_map or {}
    violations: list[RuleViolation] = []

    sum_taxable = Decimal("0")
    sum_tax = Decimal("0")

    for idx, item in enumerate(invoice.line_items):
        qty = to_decimal(item.qty)
        unit_price = to_decimal(item.unit_price)
        taxable = to_decimal(item.taxable_value)
        cgst = to_decimal(item.cgst_rate)
        sgst = to_decimal(item.sgst_rate)
        igst = to_decimal(item.igst_rate)
        tax_amt = to_decimal(item.tax_amount)
        line_total = to_decimal(item.line_total)

        expected_taxable = money_round(qty * unit_price)
        expected_tax = money_round(taxable * (cgst + sgst + igst) / Decimal("100"))
        expected_line_total = money_round(taxable + tax_amt)

        sum_taxable += taxable
        sum_tax += tax_amt

        if abs(expected_taxable - taxable) > MATH_TOLERANCE:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R06",
                    f"line_items[{idx}].taxable_value",
                    f"₹{expected_taxable} ({qty} x ₹{unit_price})",
                    f"₹{money_round(taxable)}",
                    financial_impact_inr=abs(expected_taxable - taxable),
                )
            )

        if abs(expected_tax - tax_amt) > MATH_TOLERANCE:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R06",
                    f"line_items[{idx}].tax_amount",
                    f"₹{expected_tax} ({cgst + sgst + igst}% of ₹{money_round(taxable)})",
                    f"₹{money_round(tax_amt)}",
                    financial_impact_inr=abs(expected_tax - tax_amt),
                )
            )

        if abs(expected_line_total - line_total) > MATH_TOLERANCE:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R06",
                    f"line_items[{idx}].line_total",
                    f"₹{expected_line_total} (taxable + tax)",
                    f"₹{money_round(line_total)}",
                    financial_impact_inr=abs(expected_line_total - line_total),
                )
            )

    inv_subtotal = to_decimal(invoice.subtotal)
    inv_total_tax = to_decimal(invoice.total_tax)
    inv_grand_total = to_decimal(invoice.grand_total)
    expected_grand = money_round(inv_subtotal + inv_total_tax)

    if abs(money_round(sum_taxable) - inv_subtotal) > MATH_TOLERANCE:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R07",
                "subtotal",
                f"₹{money_round(sum_taxable)} (sum of line taxable values)",
                f"₹{money_round(inv_subtotal)}",
                financial_impact_inr=abs(money_round(sum_taxable) - inv_subtotal),
            )
        )

    if abs(money_round(sum_tax) - inv_total_tax) > MATH_TOLERANCE:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R07",
                "total_tax",
                f"₹{money_round(sum_tax)} (sum of line taxes)",
                f"₹{money_round(inv_total_tax)}",
                financial_impact_inr=abs(money_round(sum_tax) - inv_total_tax),
            )
        )

    if abs(expected_grand - inv_grand_total) > ROUNDING_TOLERANCE:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R07",
                "grand_total",
                f"₹{expected_grand} (subtotal + total_tax)",
                f"₹{money_round(inv_grand_total)}",
                financial_impact_inr=abs(expected_grand - inv_grand_total),
            )
        )

    return violations


def _parse_invoice_date(raw_date: str) -> date | None:
    s = (raw_date or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d", "%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def check_mandatory_fields_and_duplicates(
    invoice: ExtractedInvoice,
    db_conn: sqlite3.Connection,
    rules_map: dict[str, dict],
    current_audit_id: str | None = None,
    reference_date: date | None = None,
) -> list[RuleViolation]:
    """Check GST-R08 (Mandatory Rule 46 fields), GST-R09 (Date validity), GST-R10 (Duplicate), GST-R12 (Threshold/Confidence)."""
    violations: list[RuleViolation] = []
    today = reference_date or date.today()

    # GST-R08: Mandatory invoice fields
    missing_fields: list[str] = []
    inv_no = (invoice.invoice_number or "").strip()
    if not inv_no:
        missing_fields.append("invoice_number")
    elif not INVOICE_NO_REGEX.match(inv_no):
        violations.append(
            _make_violation(
                rules_map,
                "GST-R08",
                "invoice_number",
                "Alphanumeric invoice number (max 16 chars, Rule 46(b))",
                inv_no,
                financial_impact_inr=Decimal("0.00"),
            )
        )
    if not (invoice.supplier_name or "").strip():
        missing_fields.append("supplier_name")
    if not (invoice.place_of_supply or "").strip():
        missing_fields.append("place_of_supply")
    if not invoice.line_items:
        missing_fields.append("line_items")

    if missing_fields:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R08",
                missing_fields[0],
                "All Rule 46 mandatory tax invoice particulars present",
                f"Missing: {', '.join(missing_fields)}",
                financial_impact_inr=to_decimal(invoice.total_tax),
            )
        )

    # GST-R09: Date validity & Sec 16(4) staleness
    parsed_date = _parse_invoice_date(invoice.invoice_date)
    if parsed_date is None:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R09",
                "invoice_date",
                "Valid ISO/calendar date (YYYY-MM-DD) within active ITC filing window",
                invoice.invoice_date or "<MISSING>",
                financial_impact_inr=to_decimal(invoice.total_tax),
            )
        )
    else:
        if parsed_date > today:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R09",
                    "invoice_date",
                    f"Invoice date on or before {today.isoformat()}",
                    parsed_date.isoformat(),
                    financial_impact_inr=to_decimal(invoice.total_tax),
                )
            )
        elif (today - parsed_date).days > 540:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R09",
                    "invoice_date",
                    "Within Sec 16(4) ITC claim window (<= 18 months / Nov 30 of next FY)",
                    f"{parsed_date.isoformat()} ({(today - parsed_date).days} days old)",
                    financial_impact_inr=to_decimal(invoice.total_tax),
                )
            )

    # GST-R10: Duplicate invoice detection
    sup_gstin_norm = (invoice.supplier_gstin or "").strip().upper()
    inv_no_norm = inv_no.upper()
    if sup_gstin_norm and inv_no_norm:
        rows = db_conn.execute(
            """
            SELECT audit_id, created_at FROM audit_logs
            WHERE UPPER(TRIM(supplier_gstin)) = ?
              AND UPPER(TRIM(invoice_number)) = ?
              AND source_type != 'sample'
            """,
            (sup_gstin_norm, inv_no_norm),
        ).fetchall()
        duplicates = [r for r in rows if r["audit_id"] != current_audit_id]
        if duplicates:
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R10",
                    "invoice_number",
                    "Unique (supplier_gstin, invoice_number) per financial year",
                    f"Duplicate of audit {duplicates[0]['audit_id']} ({inv_no_norm})",
                    financial_impact_inr=to_decimal(invoice.grand_total),
                )
            )

    # GST-R12: High-value HSN granularity & low OCR/extraction confidence escalation
    grand_total = to_decimal(invoice.grand_total)
    if invoice.extraction_confidence < 0.75:
        violations.append(
            _make_violation(
                rules_map,
                "GST-R12",
                "extraction_confidence",
                "Extraction confidence >= 0.75 for automated filing",
                f"{invoice.extraction_confidence:.2f} (requires manual verification)",
                financial_impact_inr=Decimal("0.00"),
            )
        )
    elif grand_total >= Decimal("50000"):
        short_hsns = [
            (i, (item.hsn_code or "").strip())
            for i, item in enumerate(invoice.line_items)
            if (item.hsn_code or "").strip() and len((item.hsn_code or "").strip()) < 6
        ]
        if short_hsns:
            idx0, hsn0 = short_hsns[0]
            violations.append(
                _make_violation(
                    rules_map,
                    "GST-R12",
                    f"line_items[{idx0}].hsn_code",
                    "6-digit or 8-digit HSN mandatory for high-value B2B invoice (>= ₹50,000)",
                    f"Only {len(hsn0)}-digit HSN '{hsn0}' provided on ₹{money_round(grand_total)} invoice",
                    financial_impact_inr=Decimal("0.00"),
                )
            )

    return violations


def run_deterministic_audit(
    invoice: ExtractedInvoice,
    db_conn: sqlite3.Connection,
    current_audit_id: str | None = None,
    reference_date: date | None = None,
) -> list[RuleViolation]:
    """Run all 12 deterministic GST & HSN checks against SQLite and return ordered violations."""
    rules_map = _load_rules_map(db_conn)
    violations: list[RuleViolation] = []
    violations.extend(check_gstin_rules(invoice, rules_map))
    violations.extend(check_tax_regime_routing(invoice, rules_map))
    violations.extend(check_hsn_slabs(invoice, db_conn, rules_map))
    violations.extend(check_line_and_total_math(invoice, rules_map))
    violations.extend(
        check_mandatory_fields_and_duplicates(
            invoice, db_conn, rules_map, current_audit_id=current_audit_id, reference_date=reference_date
        )
    )
    return violations
