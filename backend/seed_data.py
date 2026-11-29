"""Seed SQLite rulebook/HSN master, generate 5 real sample PDFs, and build 40-invoice eval dataset."""

from __future__ import annotations

import json
import sqlite3
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from fpdf import FPDF
from fpdf.enums import XPos, YPos

from backend.config import EVAL_DATASET_PATH, GST_STATE_CODES, SAMPLE_PDF_DIR
from backend.database import init_db
from backend.rule_engine import compute_gstin_check_digit, money_round

# ---------------------------------------------------------------------------
# 1. 35 Official Indian HSN/SAC Codes (0%, 5%, 12%, 18%, 28% + Sec 17(5) ITC)
# ---------------------------------------------------------------------------
HSN_MASTER_DATA: list[dict] = [
    # 0% Exempt Essentials & Food Grains (5)
    {"hsn_code": "100630", "description": "Semi-milled or wholly milled rice (unbranded)", "category": "Food Grains", "gst_rate": 0.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Exempt supply under Notification 02/2017-CT(R)"},
    {"hsn_code": "100199", "description": "Wheat and meslin grains (unbranded)", "category": "Food Grains", "gst_rate": 0.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Exempt agricultural grain"},
    {"hsn_code": "040120", "description": "Fresh pasteurized milk (fat 1%-6%)", "category": "Food Grains", "gst_rate": 0.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Exempt essential dairy"},
    {"hsn_code": "490110", "description": "Printed books, brochures and educational manuals", "category": "Stationery", "gst_rate": 0.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Exempt printed educational material"},
    {"hsn_code": "071340", "description": "Dried lentils and pulses (unbranded)", "category": "Food Grains", "gst_rate": 0.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Exempt food grain"},
    # 5% Essential FMCG & Freight (6)
    {"hsn_code": "090230", "description": "Black tea (packaged <= 25kg)", "category": "FMCG", "gst_rate": 5.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Standard 5% essential beverage"},
    {"hsn_code": "090121", "description": "Roasted coffee beans (non-decaffeinated)", "category": "FMCG", "gst_rate": 5.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Standard 5% slab"},
    {"hsn_code": "170199", "description": "Refined cane sugar and crystal sugar", "category": "FMCG", "gst_rate": 5.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Essential commodity 5% slab"},
    {"hsn_code": "151219", "description": "Refined sunflower-seed edible oil", "category": "FMCG", "gst_rate": 5.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Edible oil 5% slab"},
    {"hsn_code": "996511", "description": "Road freight transport (GTA without full ITC)", "category": "Logistics", "gst_rate": 5.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "GTA road transport services"},
    {"hsn_code": "300490", "description": "Medicaments and pharmaceutical formulations", "category": "FMCG", "gst_rate": 5.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Essential pharma formulations"},
    # 12% Stationery, Packaging & Processed Foods (7)
    {"hsn_code": "482010", "description": "Registers, account books, notebooks and diaries", "category": "Stationery", "gst_rate": 12.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "12% paper stationery slab"},
    {"hsn_code": "481910", "description": "Corrugated paper and paperboard shipping cartons", "category": "Packaging", "gst_rate": 12.0, "effective_from": "2024-07-01", "itc_eligible": 1, "itc_notes": "Reduced to uniform 12% slab per 53rd GST Council"},
    {"hsn_code": "392321", "description": "Polyethylene courier bags and shipping sacks", "category": "Packaging", "gst_rate": 12.0, "effective_from": "2022-07-18", "itc_eligible": 1, "itc_notes": "Standard industrial packaging"},
    {"hsn_code": "040590", "description": "Clarified butter (Ghee) and dairy spreads", "category": "FMCG", "gst_rate": 12.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Dairy fat 12% slab"},
    {"hsn_code": "200919", "description": "Packaged citrus and fruit juices", "category": "FMCG", "gst_rate": 12.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Processed beverage 12% slab"},
    {"hsn_code": "841391", "description": "Agricultural water pump components", "category": "Hardware", "gst_rate": 12.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Agri equipment 12% slab"},
    {"hsn_code": "732393", "description": "Stainless steel commercial kitchenware", "category": "FMCG", "gst_rate": 12.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Metalware 12% slab"},
    # 18% IT Hardware, Electronics, Logistics, Packaging & Personal Care (12)
    {"hsn_code": "847130", "description": "Portable laptops and notebook computers", "category": "IT Hardware", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Eligible capital/business IT hardware"},
    {"hsn_code": "851713", "description": "Smartphones and enterprise cellular handsets", "category": "Electronics", "gst_rate": 18.0, "effective_from": "2020-04-01", "itc_eligible": 1, "itc_notes": "18% telecom devices"},
    {"hsn_code": "852852", "description": "LED/IPS computer monitors for ADP systems", "category": "IT Hardware", "gst_rate": 18.0, "effective_from": "2018-01-25", "itc_eligible": 1, "itc_notes": "Standard computer display slab"},
    {"hsn_code": "844331", "description": "Multifunction laser printers and office scanners", "category": "IT Hardware", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Office automation hardware"},
    {"hsn_code": "850440", "description": "Online UPS systems and power inverters", "category": "Electronics", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Power electronics 18% slab"},
    {"hsn_code": "998314", "description": "IT consulting, SaaS licensing and cloud hosting", "category": "IT Services", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Standard SAC 998314 services"},
    {"hsn_code": "996729", "description": "Warehouse storage and logistics handling services", "category": "Logistics", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "3PL warehousing SAC"},
    {"hsn_code": "330510", "description": "Shampoos and personal hair-care preparations", "category": "FMCG", "gst_rate": 18.0, "effective_from": "2017-11-15", "itc_eligible": 1, "itc_notes": "FMCG personal care"},
    {"hsn_code": "340111", "description": "Toilet soaps and antibacterial bath bars", "category": "FMCG", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "FMCG hygiene products"},
    {"hsn_code": "960810", "description": "Ball point pens and permanent office markers", "category": "Stationery", "gst_rate": 18.0, "effective_from": "2022-07-18", "itc_eligible": 1, "itc_notes": "Revised to 18% from 12%"},
    {"hsn_code": "391910", "description": "Self-adhesive BOPP carton sealing tape rolls", "category": "Packaging", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Adhesive packaging consumables"},
    {"hsn_code": "851762", "description": "Enterprise Wi-Fi routers and network switches", "category": "IT Hardware", "gst_rate": 18.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Networking infrastructure"},
    # 28% High-Slab Electronics, Beverages & Auto (4)
    {"hsn_code": "841510", "description": "Split and window air conditioning units", "category": "Electronics", "gst_rate": 28.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "28% white goods slab"},
    {"hsn_code": "852872", "description": "Commercial colour LED television panels (>32 in)", "category": "Electronics", "gst_rate": 28.0, "effective_from": "2018-07-27", "itc_eligible": 1, "itc_notes": "28% display panel slab"},
    {"hsn_code": "220210", "description": "Carbonated and aerated soft drinks", "category": "FMCG", "gst_rate": 28.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "28% aerated beverage slab"},
    {"hsn_code": "870899", "description": "Commercial motor vehicle spare parts", "category": "Automotive", "gst_rate": 28.0, "effective_from": "2017-07-01", "itc_eligible": 1, "itc_notes": "Auto spare parts 28% slab"},
    # Blocked ITC under Sec 17(5) CGST Act (1)
    {"hsn_code": "996331", "description": "Restaurant and corporate outdoor catering services", "category": "Hospitality", "gst_rate": 5.0, "effective_from": "2017-11-15", "itc_eligible": 0, "itc_notes": "ITC blocked under Sec 17(5)(b) CGST Act unless statutory obligation or outward catering"},
]

# ---------------------------------------------------------------------------
# 2. 12 Formal GST Compliance Rules (GST-R01 through GST-R12)
# ---------------------------------------------------------------------------
GST_RULES_DATA: list[dict] = [
    {
        "rule_id": "GST-R01",
        "rule_title": "Supplier GSTIN Structure & Checksum Validation",
        "category": "Identity & Registration",
        "severity": "CRITICAL",
        "condition_summary": "Supplier GSTIN must match the 15-character PAN-embedded format, valid 37-state prefix, and mod-36 check digit.",
        "legal_excerpt": "Rule 46(a) CGST Rules, 2017: A tax invoice shall contain the name, address and Goods and Services Tax Identification Number (GSTIN) of the supplier; invalid GSTINs render Input Tax Credit (ITC) inadmissible under Sec 16(2)(aa).",
        "source_section": "CGST Rules, Rule 46(a) & Sec 16(2)",
    },
    {
        "rule_id": "GST-R02",
        "rule_title": "Buyer GSTIN Format & ITC Recipient Verification",
        "category": "Identity & Registration",
        "severity": "CRITICAL",
        "condition_summary": "B2B recipient GSTIN must pass 15-character regex, valid state code, and mod-36 check digit verification.",
        "legal_excerpt": "Rule 46(d) CGST Rules, 2017 & Sec 16(2)(a): Name, address and GSTIN of the registered recipient must be accurately stated on the tax invoice for auto-population in GSTR-2B and lawful ITC availment.",
        "source_section": "CGST Rules, Rule 46(d) & GSTR-2B",
    },
    {
        "rule_id": "GST-R03",
        "rule_title": "Intra-State (CGST+SGST) vs Inter-State (IGST) Tax Routing",
        "category": "Tax Regime Routing",
        "severity": "CRITICAL",
        "condition_summary": "When supplier state code equals Place of Supply state code, CGST + SGST must be charged equally (IGST = 0). When state codes differ, only IGST must be charged (CGST = SGST = 0).",
        "legal_excerpt": "Sec 7 & Sec 8 of IGST Act, 2017 read with Sec 77 CGST Act: Supply where location of supplier and place of supply are in the same State is intra-State (CGST+SGST); in different States is inter-State (IGST). Wrong tax head cannot be claimed as ITC.",
        "source_section": "IGST Act Sec 7-8 & CGST Act Sec 77",
    },
    {
        "rule_id": "GST-R04",
        "rule_title": "HSN/SAC Tariff Slab Rate Verification",
        "category": "Tax Rate & Classification",
        "severity": "CRITICAL",
        "condition_summary": "Total GST rate billed (CGST + SGST + IGST) on each line item must exactly match the official GST Council tariff slab in hsn_master.",
        "legal_excerpt": "Notification No. 01/2017-Central Tax (Rate) & Notification No. 11/2017-CT(R): Taxable goods and services must be charged strictly at the notified Schedule rate corresponding to their 6/8-digit HSN/SAC classification.",
        "source_section": "CGST Act Sec 9 & Rate Notifications",
    },
    {
        "rule_id": "GST-R05",
        "rule_title": "Mandatory HSN/SAC Code Presence & Tariff Lookup",
        "category": "Tax Rate & Classification",
        "severity": "WARNING",
        "condition_summary": "Every taxable line item must specify a valid 4-to-8 digit numeric HSN/SAC code present in the GST tariff schedule.",
        "legal_excerpt": "Rule 46(g) CGST Rules & Notification No. 78/2020-CT: Harmonised System of Nomenclature (HSN) code for goods or SAC for services is mandatory on B2B tax invoices.",
        "source_section": "CGST Rules, Rule 46(g) & Notif 78/2020",
    },
    {
        "rule_id": "GST-R06",
        "rule_title": "Line-Item Taxable Value & Tax Arithmetic Check",
        "category": "Arithmetic Reconciliation",
        "severity": "CRITICAL",
        "condition_summary": "Pure Decimal check verifying qty * unit_price == taxable_value, taxable_value * rate / 100 == tax_amount, and taxable_value + tax_amount == line_total.",
        "legal_excerpt": "Sec 15 CGST Act, 2017 & Rule 46(h)-(l): Taxable value and corresponding tax charged per line item must reconcile mathematically without undisclosed rounding or arithmetic drift.",
        "source_section": "CGST Act Sec 15 & Rule 46(h)-(l)",
    },
    {
        "rule_id": "GST-R07",
        "rule_title": "Invoice Subtotal, Total Tax & Grand Total Reconciliation",
        "category": "Arithmetic Reconciliation",
        "severity": "CRITICAL",
        "condition_summary": "Sum of line taxable values must equal invoice subtotal, sum of line taxes must equal total_tax, and subtotal + total_tax must equal grand_total (within Sec 170 ₹0.50 rounding).",
        "legal_excerpt": "Sec 170 CGST Act, 2017 & Rule 46(m): Total value of supply inclusive of tax must reconcile exactly with line-level taxable sums and tax totals; unexplained invoice inflation is disallowed.",
        "source_section": "CGST Act Sec 170 & Rule 46(m)",
    },
    {
        "rule_id": "GST-R08",
        "rule_title": "Mandatory Rule 46 Tax Invoice Particulars",
        "category": "Document Completeness",
        "severity": "CRITICAL",
        "condition_summary": "Invoice must include a valid <=16 char invoice number, supplier name, place of supply, and at least one billed line item.",
        "legal_excerpt": "Rule 46(b), (e), (f) CGST Rules, 2017: Consecutive serial number not exceeding 16 characters, supplier name, place of supply with State code, and line descriptions are statutory prerequisites.",
        "source_section": "CGST Rules, Rule 46(b)-(f)",
    },
    {
        "rule_id": "GST-R09",
        "rule_title": "Invoice Date Validity & Sec 16(4) ITC Time-Bar",
        "category": "Temporal & Filing Window",
        "severity": "WARNING",
        "condition_summary": "Invoice date must be a valid non-future calendar date and within the active Sec 16(4) ITC claim window (<= 540 days).",
        "legal_excerpt": "Sec 16(4) CGST Act, 2017 (amended Finance Act 2022): A registered person shall not be entitled to take Input Tax Credit after the 30th day of November following the end of the financial year to which the invoice pertains.",
        "source_section": "CGST Act Sec 16(4)",
    },
    {
        "rule_id": "GST-R10",
        "rule_title": "Duplicate Invoice & Double-ITC Prevention",
        "category": "Fraud & Duplicate Control",
        "severity": "CRITICAL",
        "condition_summary": "The (supplier_gstin, invoice_number) pair must not match an already audited invoice in audit_logs.",
        "legal_excerpt": "Sec 16(2)(b) & Sec 122(1) CGST Act: Claiming Input Tax Credit more than once against the same supplier tax invoice attracts 100% tax reversal plus interest u/s 50 and penalty.",
        "source_section": "CGST Act Sec 16(2) & Sec 122(1)",
    },
    {
        "rule_id": "GST-R11",
        "rule_title": "Blocked Credit (Sec 17(5)) & Reverse Charge Mechanism Check",
        "category": "ITC Eligibility & RCM",
        "severity": "WARNING",
        "condition_summary": "Flags HSN/SAC items marked ITC-ineligible under Sec 17(5) (e.g., catering) or Reverse Charge (RCM) invoices where supplier erroneously billed forward tax.",
        "legal_excerpt": "Sec 17(5) & Sec 9(3) CGST Act, 2017: ITC is blocked on food/beverages/outdoor catering and motor vehicles except specified exceptions; under RCM, recipient discharges tax directly and supplier invoice must carry zero forward tax.",
        "source_section": "CGST Act Sec 17(5) & Sec 9(3)",
    },
    {
        "rule_id": "GST-R12",
        "rule_title": "High-Value 6-Digit HSN Granularity & OCR Confidence Gate",
        "category": "Controls & Escalation",
        "severity": "WARNING",
        "condition_summary": "Invoices >= ₹50,000 require >= 6-digit HSN codes; any extraction with confidence < 0.75 requires human CA/clerk sign-off.",
        "legal_excerpt": "Notification No. 78/2020-CT & Rule 138 E-Way Bill Threshold: High-value consignments (>= ₹50,000) require granular 6-digit HSN classification and clear documentary legibility prior to GSTR-2B sign-off.",
        "source_section": "Notif 78/2020-CT & Rule 138",
    },
]


def make_gstin(state_code: str, pan: str, entity_num: str = "1") -> str:
    """Construct a mathematically valid 15-character GSTIN with official mod-36 check digit."""
    prefix14 = f"{state_code}{pan.upper()}{entity_num.upper()}Z"
    return prefix14 + compute_gstin_check_digit(prefix14)


def _build_invoice_dict(
    invoice_number: str,
    invoice_date: str,
    supplier_name: str,
    supplier_gstin: str,
    buyer_gstin: str,
    place_of_supply: str,
    items: list[dict],
    subtotal_override: float | None = None,
    total_tax_override: float | None = None,
    grand_total_override: float | None = None,
    extraction_confidence: float = 1.0,
    is_reverse_charge: bool = False,
) -> dict:
    sub = sum(Decimal(str(it["taxable_value"])) for it in items)
    tax = sum(Decimal(str(it["tax_amount"])) for it in items)
    grand = sub + tax
    return {
        "invoice_number": invoice_number,
        "invoice_date": invoice_date,
        "supplier_name": supplier_name,
        "supplier_gstin": supplier_gstin,
        "buyer_gstin": buyer_gstin,
        "place_of_supply": place_of_supply,
        "line_items": items,
        "subtotal": float(money_round(sub)) if subtotal_override is None else subtotal_override,
        "total_tax": float(money_round(tax)) if total_tax_override is None else total_tax_override,
        "grand_total": float(money_round(grand)) if grand_total_override is None else grand_total_override,
        "extraction_confidence": extraction_confidence,
        "is_reverse_charge": is_reverse_charge,
    }


def _line(
    desc: str,
    hsn: str,
    qty: float,
    unit_price: float,
    cgst: float,
    sgst: float,
    igst: float,
    taxable_override: float | None = None,
    tax_override: float | None = None,
    total_override: float | None = None,
) -> dict:
    q = Decimal(str(qty))
    p = Decimal(str(unit_price))
    taxable = money_round(q * p) if taxable_override is None else Decimal(str(taxable_override))
    rate = Decimal(str(cgst)) + Decimal(str(sgst)) + Decimal(str(igst))
    tax_amt = money_round(taxable * rate / Decimal("100")) if tax_override is None else Decimal(str(tax_override))
    line_tot = money_round(taxable + tax_amt) if total_override is None else Decimal(str(total_override))
    return {
        "description": desc,
        "hsn_code": hsn,
        "qty": qty,
        "unit_price": unit_price,
        "taxable_value": float(taxable),
        "cgst_rate": cgst,
        "sgst_rate": sgst,
        "igst_rate": igst,
        "tax_amount": float(tax_amt),
        "line_total": float(line_tot),
    }


# ---------------------------------------------------------------------------
# 3. 5 Sample Scenarios + Real Downloadable PDFs
# ---------------------------------------------------------------------------
def get_sample_scenarios() -> list[dict]:
    today = date.today()
    d_str = (today - timedelta(days=5)).isoformat()
    mh_sup = make_gstin("27", "AABCU9603R")
    mh_buy = make_gstin("27", "AAACH7409R")
    ka_sup = make_gstin("29", "AAACK8421B")
    dl_sup = make_gstin("07", "AABCD4112G")
    bad_gstin = mh_sup[:14] + ("X" if mh_sup[14] != "X" else "Y")

    return [
        {
            "sample_id": "sample_01_clean",
            "title": "Clean B2B IT Hardware Invoice",
            "category": "Clean",
            "subtitle": "Intra-State Maharashtra | HSN 847130 & 852852 @ 18%",
            "filename": "sample_01_clean.pdf",
            "expected_verdict": "SAFE_TO_FILE",
            "invoice": _build_invoice_dict(
                invoice_number="INV-MH-2026-0101",
                invoice_date=d_str,
                supplier_name="Apex Infotech Systems Pvt Ltd",
                supplier_gstin=mh_sup,
                buyer_gstin=mh_buy,
                place_of_supply="27-Maharashtra",
                items=[
                    _line("Business Pro 14 Laptops", "847130", 2, 55000.0, 9.0, 9.0, 0.0),
                    _line("27-inch IPS Monitors", "852852", 4, 15000.0, 9.0, 9.0, 0.0),
                ],
            ),
        },
        {
            "sample_id": "sample_02_hsn_trap",
            "title": "HSN Tax-Slab Overcharge Trap",
            "category": "HSN Trap",
            "subtitle": "Packaging cartons (481910) & notebooks (482010) billed at 18% instead of 12%",
            "filename": "sample_02_hsn_trap.pdf",
            "expected_verdict": "FIX_REQUIRED",
            "invoice": _build_invoice_dict(
                invoice_number="INV-MH-2026-0204",
                invoice_date=d_str,
                supplier_name="Pragati Packaging & Stationery Co",
                supplier_gstin=mh_sup,
                buyer_gstin=mh_buy,
                place_of_supply="27-Maharashtra",
                items=[
                    _line("5-Ply Corrugated Shipping Cartons", "481910", 500, 60.0, 9.0, 9.0, 0.0),
                    _line("Spiral Bound Ledger Notebooks", "482010", 200, 100.0, 9.0, 9.0, 0.0),
                ],
            ),
        },
        {
            "sample_id": "sample_03_interstate_tax_error",
            "title": "Inter-State CGST/SGST Routing Error",
            "category": "Inter-State Tax Error",
            "subtitle": "Karnataka (29) to Maharashtra (27) billed with CGST+SGST instead of IGST",
            "filename": "sample_03_interstate_tax_error.pdf",
            "expected_verdict": "FIX_REQUIRED",
            "invoice": _build_invoice_dict(
                invoice_number="INV-KA-2026-0319",
                invoice_date=d_str,
                supplier_name="Deccan Cloud & Network Gear LLP",
                supplier_gstin=ka_sup,
                buyer_gstin=mh_buy,
                place_of_supply="27-Maharashtra",
                items=[
                    _line("Enterprise Managed Gigabit Switch", "851762", 3, 24000.0, 9.0, 9.0, 0.0),
                    _line("Online 2kVA UPS Backup Unit", "850440", 2, 18000.0, 9.0, 9.0, 0.0),
                ],
            ),
        },
        {
            "sample_id": "sample_04_math_drift",
            "title": "Hidden ₹120 Arithmetic Drift",
            "category": "Math Drift",
            "subtitle": "Taxable subtotal & grand total padded by ₹120.00 above actual line math",
            "filename": "sample_04_math_drift.pdf",
            "expected_verdict": "FIX_REQUIRED",
            "invoice": _build_invoice_dict(
                invoice_number="INV-KA-2026-0442",
                invoice_date=d_str,
                supplier_name="Kaveri Wholesale FMCG Distributors",
                supplier_gstin=ka_sup,
                buyer_gstin=make_gstin("29", "AAACH7409R"),
                place_of_supply="29-Karnataka",
                items=[
                    _line("Assam CTC Black Tea (1kg Packs)", "090230", 40, 350.0, 2.5, 2.5, 0.0),
                    _line("Refined Sunflower Oil (15L Tin)", "151219", 10, 2100.0, 2.5, 2.5, 0.0),
                ],
                grand_total_override=36870.0,  # True grand total is 35000 + 1750 = 36750 (+120 drift)
            ),
        },
        {
            "sample_id": "sample_05_multi_error",
            "title": "Multi-Error Compliance Escalation",
            "category": "Multi-Error",
            "subtitle": "Corrupted GSTIN checksum + 18% on 5% Sugar + Sec 17(5) Blocked Catering ITC",
            "filename": "sample_05_multi_error.pdf",
            "expected_verdict": "ESCALATE_TO_CA",
            "invoice": _build_invoice_dict(
                invoice_number="INV-DL-2026-0588",
                invoice_date=d_str,
                supplier_name="Capital Hospitality & Trade Corp",
                supplier_gstin=bad_gstin,
                buyer_gstin=mh_buy,
                place_of_supply="27-Maharashtra",
                items=[
                    _line("Refined Cane Sugar Bulk Bag", "170199", 20, 2200.0, 0.0, 0.0, 18.0),
                    _line("Annual Team Lunch Catering Service", "996331", 1, 25000.0, 0.0, 0.0, 5.0),
                ],
            ),
        },
    ]


def _render_invoice_pdf(scenario: dict, out_path: Path) -> None:
    """Render a clean, realistic Indian B2B Tax Invoice PDF using fpdf2."""
    inv = scenario["invoice"]
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    safe_title = scenario["title"].replace("₹", "INR ")

    # Header bar
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 9, "TAX INVOICE", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(80, 80, 90)
    pdf.cell(
        0,
        5,
        f"Issued under Rule 46 of CGST Rules, 2017  |  Scenario: {safe_title}",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(3)

    # Supplier & Invoice metadata box
    pdf.set_text_color(10, 10, 15)
    pdf.set_draw_color(210, 210, 215)
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(95, 6, f"Supplier: {inv['supplier_name']}", border="LT", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.cell(95, 6, f"Invoice No: {inv['invoice_number']}", border="RT", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_font("Helvetica", "", 9)
    pdf.cell(95, 6, f"Supplier GSTIN: {inv['supplier_gstin']}", border="L", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.cell(95, 6, f"Invoice Date: {inv['invoice_date']}", border="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.cell(95, 6, f"Buyer GSTIN: {inv['buyer_gstin']}", border="LB", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.cell(95, 6, f"Place of Supply: {inv['place_of_supply']}", border="RB", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(5)

    # Line items table header
    col_w = [56, 18, 12, 20, 24, 15, 15, 30]
    headers = ["Description", "HSN", "Qty", "Rate (INR)", "Taxable", "CGST%", "SGST/IGST", "Line Total"]
    pdf.set_fill_color(244, 244, 246)
    pdf.set_font("Helvetica", "B", 8)
    for w, h in zip(col_w, headers):
        pdf.cell(w, 7, h, border=1, fill=True, align="C" if w < 40 else "L")
    pdf.ln()

    pdf.set_font("Helvetica", "", 8)
    for item in inv["line_items"]:
        tax_split = (
            f"I:{item['igst_rate']}%"
            if float(item["igst_rate"]) > 0
            else f"S:{item['sgst_rate']}%"
        )
        row_vals = [
            item["description"][:32],
            str(item["hsn_code"]),
            f"{item['qty']:g}",
            f"{item['unit_price']:,.2f}",
            f"{item['taxable_value']:,.2f}",
            f"{item['cgst_rate']}%",
            tax_split,
            f"{item['line_total']:,.2f}",
        ]
        for idx, (w, val) in enumerate(zip(col_w, row_vals)):
            align = "L" if idx == 0 else "R"
            if idx == 1:
                align = "C"
            pdf.cell(w, 7, val, border=1, align=align)
        pdf.ln()

    pdf.ln(5)
    pdf.set_font("Helvetica", "", 9)
    pdf.cell(140, 6, "Taxable Subtotal (INR):", align="R")
    pdf.cell(50, 6, f"INR {inv['subtotal']:,.2f}", border=1, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.cell(140, 6, "Total GST Tax (INR):", align="R")
    pdf.cell(50, 6, f"INR {inv['total_tax']:,.2f}", border=1, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(140, 7, "Grand Total Payable (INR):", align="R")
    pdf.cell(50, 7, f"INR {inv['grand_total']:,.2f}", border=1, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(6)
    pdf.set_font("Helvetica", "I", 8)
    pdf.set_text_color(100, 100, 110)
    pdf.cell(
        0,
        5,
        "Generated by LedgerGuard Compliance Test Suite (fpdf2) - Authorised Signatory",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    pdf.output(str(out_path))


# ---------------------------------------------------------------------------
# 4. 40-Invoice Synthetic Evaluation Benchmark (15 Clean + 25 Traps)
# ---------------------------------------------------------------------------
def build_eval_dataset() -> list[dict]:
    today = date.today()
    recent = (today - timedelta(days=10)).isoformat()
    cases: list[dict] = []

    state_pairs = [
        ("27", "27", "27-Maharashtra"),
        ("29", "29", "29-Karnataka"),
        ("07", "07", "07-Delhi"),
        ("33", "33", "33-Tamil Nadu"),
        ("24", "24", "24-Gujarat"),
        ("36", "36", "36-Telangana"),
        ("19", "19", "19-West Bengal"),
        ("09", "09", "09-Uttar Pradesh"),
        ("27", "29", "29-Karnataka"),
        ("29", "27", "27-Maharashtra"),
        ("07", "06", "06-Haryana"),
        ("24", "33", "33-Tamil Nadu"),
        ("36", "08", "08-Rajasthan"),
        ("19", "27", "27-Maharashtra"),
        ("03", "07", "07-Delhi"),
    ]

    clean_items_pool = [
        ("Enterprise Laptops", "847130", 2, 52000.0, 18.0),
        ("LED IPS Monitors", "852852", 5, 14500.0, 18.0),
        ("Corrugated Cartons", "481910", 400, 55.0, 12.0),
        ("Ledger Notebooks", "482010", 150, 90.0, 12.0),
        ("Black Tea Packs", "090230", 80, 320.0, 5.0),
        ("Sunflower Oil Tins", "151219", 15, 2200.0, 5.0),
        ("Unbranded Milled Rice", "100630", 10, 2800.0, 0.0),
        ("Printed Tech Manuals", "490110", 100, 180.0, 0.0),
        ("Split Air Conditioners", "841510", 2, 42000.0, 28.0),
        ("SaaS Cloud Subscription", "998314", 1, 35000.0, 18.0),
        ("BOPP Sealing Tape", "391910", 120, 85.0, 18.0),
        ("3PL Warehouse Handling", "996729", 1, 22000.0, 18.0),
        ("Clarified Butter Ghee", "040590", 30, 580.0, 12.0),
        ("GTA Freight Services", "996511", 1, 18500.0, 5.0),
        ("Network Switches", "851762", 3, 19500.0, 18.0),
    ]

    # 15 Clean Invoices
    for i in range(15):
        s_state, b_state, pos = state_pairs[i]
        sup_gstin = make_gstin(s_state, f"AAABC{1000 + i}D")
        buy_gstin = make_gstin(b_state, f"AAACX{2000 + i}F")
        desc, hsn, qty, price, rate = clean_items_pool[i]
        is_intra = s_state == b_state
        cgst = rate / 2 if is_intra else 0.0
        sgst = rate / 2 if is_intra else 0.0
        igst = 0.0 if is_intra else rate

        inv = _build_invoice_dict(
            invoice_number=f"CLN-2026-{1001 + i}",
            invoice_date=recent,
            supplier_name=f"Verified Vendor {i + 1} Pvt Ltd",
            supplier_gstin=sup_gstin,
            buyer_gstin=buy_gstin,
            place_of_supply=pos,
            items=[_line(desc, hsn, qty, price, cgst, sgst, igst)],
        )
        cases.append(
            {
                "case_id": f"EVAL-{i + 1:02d}",
                "category": "Clean",
                "description": f"Clean {'Intra-State' if is_intra else 'Inter-State'} invoice ({hsn} @ {rate}%)",
                "expected_is_compliant": True,
                "expected_rule_ids": [],
                "expected_verdict": "SAFE_TO_FILE",
                "seed_prior_audit": False,
                "invoice": inv,
            }
        )

    # 25 Trap Invoices
    mh_sup = make_gstin("27", "AABCU9603R")
    mh_buy = make_gstin("27", "AAACH7409R")
    ka_sup = make_gstin("29", "AAACK8421B")
    ka_buy = make_gstin("29", "AAACM3112K")
    dl_sup = make_gstin("07", "AABCD4112G")
    tn_buy = make_gstin("33", "AAACT5519P")

    traps: list[tuple[str, str, str, list[str], dict, bool]] = [
        # 6 Wrong HSN Slab (GST-R04)
        (
            "HSN Slab Error",
            "Corrugated cartons (481910, 12%) wrongly billed at 18%",
            "FIX_REQUIRED",
            ["GST-R04"],
            _build_invoice_dict("TRP-HSN-01", recent, "BoxCraft Packaging", mh_sup, mh_buy, "27-Maharashtra", [_line("Corrugated Cartons", "481910", 200, 75.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "HSN Slab Error",
            "Black tea (090230, 5%) wrongly billed at 18%",
            "FIX_REQUIRED",
            ["GST-R04"],
            _build_invoice_dict("TRP-HSN-02", recent, "Nilgiri Tea Estates", ka_sup, ka_buy, "29-Karnataka", [_line("Black Tea Bulk", "090230", 50, 400.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "HSN Slab Error",
            "Computer monitors (852852, 18%) under-billed at 12%",
            "FIX_REQUIRED",
            ["GST-R04"],
            _build_invoice_dict("TRP-HSN-03", recent, "VisionDisplay India", mh_sup, tn_buy, "33-Tamil Nadu", [_line("27in LED Monitor", "852852", 3, 14000.0, 0.0, 0.0, 12.0)]),
            False,
        ),
        (
            "HSN Slab Error",
            "Unbranded milled rice (100630, 0%) wrongly taxed at 5%",
            "FIX_REQUIRED",
            ["GST-R04"],
            _build_invoice_dict("TRP-HSN-04", recent, "Shakti Agro Mills", dl_sup, mh_buy, "27-Maharashtra", [_line("Unbranded Basmati Rice", "100630", 20, 1800.0, 0.0, 0.0, 5.0)]),
            False,
        ),
        (
            "HSN Slab Error",
            "Split AC units (841510, 28%) under-billed at 18%",
            "FIX_REQUIRED",
            ["GST-R04"],
            _build_invoice_dict("TRP-HSN-05", recent, "CoolTech Appliances", mh_sup, mh_buy, "27-Maharashtra", [_line("Split Inverter AC 1.5T", "841510", 1, 38000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "HSN Slab Error",
            "Refined cane sugar (170199, 5%) wrongly billed at 12%",
            "FIX_REQUIRED",
            ["GST-R04"],
            _build_invoice_dict("TRP-HSN-06", recent, "Deccan Sugar Traders", ka_sup, ka_buy, "29-Karnataka", [_line("Refined Sugar 50kg", "170199", 15, 2100.0, 6.0, 6.0, 0.0)]),
            False,
        ),
        # 5 Inter/Intra-State Tax Routing Errors (GST-R03)
        (
            "Inter-State Tax Error",
            "Karnataka (29) to Maharashtra (27) billed CGST+SGST instead of IGST",
            "FIX_REQUIRED",
            ["GST-R03"],
            _build_invoice_dict("TRP-RTE-01", recent, "Deccan Cloud Gear", ka_sup, mh_buy, "27-Maharashtra", [_line("Enterprise Routers", "851762", 2, 22000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "Inter-State Tax Error",
            "Delhi (07) to Tamil Nadu (33) billed CGST+SGST instead of IGST",
            "FIX_REQUIRED",
            ["GST-R03"],
            _build_invoice_dict("TRP-RTE-02", recent, "NorthStar IT Solutions", dl_sup, tn_buy, "33-Tamil Nadu", [_line("SaaS Annual License", "998314", 1, 40000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "Inter-State Tax Error",
            "Intra-state Maharashtra (27->27) wrongly billed IGST instead of CGST+SGST",
            "FIX_REQUIRED",
            ["GST-R03"],
            _build_invoice_dict("TRP-RTE-03", recent, "Apex Infotech MH", mh_sup, mh_buy, "27-Maharashtra", [_line("Laser Printer", "844331", 2, 19000.0, 0.0, 0.0, 18.0)]),
            False,
        ),
        (
            "Inter-State Tax Error",
            "Intra-state Karnataka (29->29) with mismatched CGST 9% vs SGST 6% (Wait: 15% vs 18% triggers R04 too, so use 12% item with 9% CGST + 3% SGST!)",
            "FIX_REQUIRED",
            ["GST-R03"],
            _build_invoice_dict("TRP-RTE-04", recent, "Mysore Stationery Co", ka_sup, ka_buy, "29-Karnataka", [_line("Spiral Notebooks", "482010", 100, 100.0, 9.0, 3.0, 0.0)]),
            False,
        ),
        (
            "Inter-State Tax Error",
            "Maharashtra (27) to Karnataka (29) billed CGST+SGST instead of IGST",
            "FIX_REQUIRED",
            ["GST-R03"],
            _build_invoice_dict("TRP-RTE-05", recent, "Sahyadri Logistics", mh_sup, ka_buy, "29-Karnataka", [_line("3PL Storage Service", "996729", 1, 30000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        # 4 Math / Rounding Errors (GST-R06 / GST-R07)
        (
            "Math / Rounding Drift",
            "Hidden ₹120 grand_total inflation above line total sum",
            "FIX_REQUIRED",
            ["GST-R07"],
            _build_invoice_dict("TRP-MTH-01", recent, "Kaveri FMCG", ka_sup, ka_buy, "29-Karnataka", [_line("Black Tea Packs", "090230", 50, 300.0, 2.5, 2.5, 0.0)], grand_total_override=15870.0),
            False,
        ),
        (
            "Math / Rounding Drift",
            "Line taxable_value inflated by ₹500 over qty * unit_price (and subtotal synced)",
            "FIX_REQUIRED",
            ["GST-R06"],
            _build_invoice_dict("TRP-MTH-02", recent, "Metro Office Supply", mh_sup, mh_buy, "27-Maharashtra", [_line("Ball Point Pens", "960810", 100, 40.0, 9.0, 9.0, 0.0, taxable_override=4500.0, tax_override=810.0, total_override=5310.0)]),
            False,
        ),
        (
            "Math / Rounding Drift",
            "Line tax_amount miscalculated by ₹180 (billed 990 instead of 810 on 4500 @ 18%)",
            "FIX_REQUIRED",
            ["GST-R06"],
            _build_invoice_dict("TRP-MTH-03", recent, "Precision Packaging", mh_sup, mh_buy, "27-Maharashtra", [_line("BOPP Packing Tape", "391910", 50, 90.0, 9.0, 9.0, 0.0, tax_override=990.0, total_override=5490.0)]),
            False,
        ),
        (
            "Math / Rounding Drift",
            "Invoice subtotal does not equal sum of line taxable values (₹200 discrepancy)",
            "FIX_REQUIRED",
            ["GST-R07"],
            _build_invoice_dict("TRP-MTH-04", recent, "Rapid Freight India", dl_sup, mh_buy, "27-Maharashtra", [_line("GTA Freight", "996511", 1, 20000.0, 0.0, 0.0, 5.0)], subtotal_override=20200.0),
            False,
        ),
        # 3 Invalid GSTIN (GST-R01 / GST-R02)
        (
            "Invalid GSTIN",
            "Supplier GSTIN has invalid mod-36 check digit",
            "ESCALATE_TO_CA",
            ["GST-R01"],
            _build_invoice_dict("TRP-GST-01", recent, "Shady Traders", mh_sup[:14] + ("Z" if mh_sup[14] != "Z" else "A"), mh_buy, "27-Maharashtra", [_line("Laptops", "847130", 1, 45000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "Invalid GSTIN",
            "Supplier GSTIN contains invalid state code '99'",
            "ESCALATE_TO_CA",
            ["GST-R01"],
            _build_invoice_dict("TRP-GST-02", recent, "Unknown Zone Corp", "99AABCU9603R1Z5", mh_buy, "27-Maharashtra", [_line("UPS Unit", "850440", 2, 12000.0, 0.0, 0.0, 18.0)]),
            False,
        ),
        (
            "Invalid GSTIN",
            "Buyer GSTIN missing on high-value B2B invoice",
            "ESCALATE_TO_CA",
            ["GST-R02"],
            _build_invoice_dict("TRP-GST-03", recent, "Apex Infotech", mh_sup, "", "27-Maharashtra", [_line("Smartphones", "851713", 2, 26000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        # 2 Missing HSN (GST-R05)
        (
            "Missing HSN",
            "Missing HSN code on high-value IT hardware line item",
            "FIX_REQUIRED",
            ["GST-R05"],
            _build_invoice_dict("TRP-HSN-M1", recent, "TechNova Supplies", mh_sup, mh_buy, "27-Maharashtra", [_line("Rackmount Server Node", "", 1, 65000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "Missing HSN",
            "Unrecognized 4-digit invalid HSN code '9999'",
            "FIX_REQUIRED",
            ["GST-R05"],
            _build_invoice_dict("TRP-HSN-M2", recent, "OfficeMart India", ka_sup, ka_buy, "29-Karnataka", [_line("Miscellaneous Hardware", "9999", 5, 3000.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        # 2 Duplicate Invoice Detection (GST-R10)
        (
            "Duplicate Invoice",
            "Duplicate invoice number from same supplier GSTIN already in audit_logs",
            "ESCALATE_TO_CA",
            ["GST-R10"],
            _build_invoice_dict("DUP-MH-2026-881", recent, "Apex Infotech Systems", mh_sup, mh_buy, "27-Maharashtra", [_line("Laptops", "847130", 1, 48000.0, 9.0, 9.0, 0.0)]),
            True,
        ),
        (
            "Duplicate Invoice",
            "Re-submitted Karnataka supplier invoice number (double ITC risk)",
            "ESCALATE_TO_CA",
            ["GST-R10"],
            _build_invoice_dict("DUP-KA-2026-992", recent, "Deccan Cloud Gear", ka_sup, mh_buy, "27-Maharashtra", [_line("Network Switches", "851762", 2, 16000.0, 0.0, 0.0, 18.0)]),
            True,
        ),
        # 3 Multi-Error & Blocked ITC Escalation Traps
        (
            "Multi-Error Trap",
            "Inter-state CGST/SGST routing error + wrong HSN slab (481910 @ 18%)",
            "ESCALATE_TO_CA",
            ["GST-R03", "GST-R04"],
            _build_invoice_dict("TRP-MLT-01", recent, "Deccan Packaging LLP", ka_sup, mh_buy, "27-Maharashtra", [_line("Corrugated Cartons", "481910", 300, 60.0, 9.0, 9.0, 0.0)]),
            False,
        ),
        (
            "Multi-Error Trap",
            "Corrupted supplier GSTIN + ₹120 grand total math drift",
            "ESCALATE_TO_CA",
            ["GST-R01", "GST-R07"],
            _build_invoice_dict("TRP-MLT-02", recent, "Rogue Vendors Ltd", mh_sup[:14] + ("0" if mh_sup[14] != "0" else "1"), mh_buy, "27-Maharashtra", [_line("Shampoo Cases", "330510", 20, 1000.0, 9.0, 9.0, 0.0)], grand_total_override=23720.0),
            False,
        ),
        (
            "Multi-Error Trap",
            "Sec 17(5) Blocked Catering ITC (996331) + wrong HSN slab on Sugar (170199 @ 18%)",
            "ESCALATE_TO_CA",
            ["GST-R04", "GST-R11"],
            _build_invoice_dict("TRP-MLT-03", recent, "Capital Hospitality Corp", mh_sup, mh_buy, "27-Maharashtra", [_line("Refined Sugar", "170199", 10, 2000.0, 9.0, 9.0, 0.0), _line("Staff Catering", "996331", 1, 15000.0, 2.5, 2.5, 0.0)]),
            False,
        ),
    ]

    for idx, (cat, desc, exp_verdict, exp_rules, inv, seed_dup) in enumerate(traps, start=16):
        cases.append(
            {
                "case_id": f"EVAL-{idx:02d}",
                "category": cat,
                "description": desc,
                "expected_is_compliant": False,
                "expected_rule_ids": sorted(exp_rules),
                "expected_verdict": exp_verdict,
                "seed_prior_audit": seed_dup,
                "invoice": inv,
            }
        )

    assert len(cases) == 40, f"Expected 40 eval cases, got {len(cases)}"
    return cases


def seed_database(conn: sqlite3.Connection) -> None:
    """Populate hsn_master and gst_rules tables idempotently."""
    assert len(HSN_MASTER_DATA) == 35, f"Expected 35 HSN codes, got {len(HSN_MASTER_DATA)}"
    assert len(GST_RULES_DATA) == 12, f"Expected 12 GST rules, got {len(GST_RULES_DATA)}"

    for row in HSN_MASTER_DATA:
        rate = float(row["gst_rate"])
        half = rate / 2.0
        conn.execute(
            """
            INSERT OR REPLACE INTO hsn_master
            (hsn_code, description, category, gst_rate, cgst_rate, sgst_rate, igst_rate, effective_from, itc_eligible, itc_notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                row["hsn_code"],
                row["description"],
                row["category"],
                rate,
                half,
                half,
                rate,
                row["effective_from"],
                int(row["itc_eligible"]),
                row["itc_notes"],
            ),
        )

    for rule in GST_RULES_DATA:
        conn.execute(
            """
            INSERT OR REPLACE INTO gst_rules
            (rule_id, rule_title, category, severity, condition_summary, legal_excerpt, source_section)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rule["rule_id"],
                rule["rule_title"],
                rule["category"],
                rule["severity"],
                rule["condition_summary"],
                rule["legal_excerpt"],
                rule["source_section"],
            ),
        )
    conn.commit()


def generate_all() -> None:
    conn = init_db()
    seed_database(conn)

    # Generate 5 real sample PDFs
    SAMPLE_PDF_DIR.mkdir(parents=True, exist_ok=True)
    scenarios = get_sample_scenarios()
    for sc in scenarios:
        _render_invoice_pdf(sc, SAMPLE_PDF_DIR / sc["filename"])

    # Write 40-invoice eval dataset
    cases = build_eval_dataset()
    EVAL_DATASET_PATH.write_text(json.dumps(cases, indent=2), encoding="utf-8")
    conn.close()
    print(f"Seeded {len(HSN_MASTER_DATA)} HSN codes & {len(GST_RULES_DATA)} GST rules into SQLite.")
    print(f"Generated {len(scenarios)} sample PDFs in {SAMPLE_PDF_DIR}.")
    print(f"Wrote {len(cases)} benchmark cases to {EVAL_DATASET_PATH}.")


if __name__ == "__main__":
    generate_all()
