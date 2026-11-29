"""40-invoice automated evaluation benchmark runner for LedgerGuard."""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
import time
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from backend.advisor import generate_grounded_report
from backend.config import EVAL_DATASET_PATH, estimate_cost_usd
from backend.database import init_db
from backend.rule_engine import run_deterministic_audit
from backend.schemas import ExtractedInvoice
from backend.seed_data import generate_all, seed_database


def _create_isolated_eval_conn(source_conn: sqlite3.Connection) -> sqlite3.Connection:
    """Create an in-memory SQLite DB seeded with hsn_master & gst_rules for clean eval isolation."""
    mem = sqlite3.connect(":memory:")
    mem.row_factory = sqlite3.Row
    mem.executescript(
        """
        CREATE TABLE hsn_master (
            hsn_code TEXT PRIMARY KEY, description TEXT, category TEXT, gst_rate REAL,
            cgst_rate REAL, sgst_rate REAL, igst_rate REAL, effective_from TEXT,
            itc_eligible INTEGER, itc_notes TEXT
        );
        CREATE TABLE gst_rules (
            rule_id TEXT PRIMARY KEY, rule_title TEXT, category TEXT, severity TEXT,
            condition_summary TEXT, legal_excerpt TEXT, source_section TEXT
        );
        CREATE TABLE audit_logs (
            audit_id TEXT PRIMARY KEY, created_at TEXT, source_filename TEXT, source_type TEXT,
            invoice_number TEXT, invoice_date TEXT, supplier_name TEXT, supplier_gstin TEXT,
            buyer_gstin TEXT, grand_total TEXT, verdict TEXT, total_risk_inr TEXT,
            violations_json TEXT, invoice_json TEXT, explanation_json TEXT,
            latency_ms INTEGER, token_usage_json TEXT, estimated_cost_usd REAL,
            is_grounded_verified INTEGER
        );
        """
    )
    seed_database(mem)
    return mem


def _seed_prior_duplicate(mem_conn: sqlite3.Connection, inv: ExtractedInvoice, case_id: str) -> None:
    mem_conn.execute(
        """
        INSERT INTO audit_logs (
            audit_id, created_at, source_filename, source_type, invoice_number, invoice_date,
            supplier_name, supplier_gstin, buyer_gstin, grand_total, verdict, total_risk_inr,
            violations_json, invoice_json, explanation_json, latency_ms, token_usage_json,
            estimated_cost_usd, is_grounded_verified
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            f"PRIOR-{case_id}",
            datetime.now(timezone.utc).isoformat(),
            f"{case_id}_prior.pdf",
            "seed",
            inv.invoice_number,
            inv.invoice_date,
            inv.supplier_name,
            inv.supplier_gstin,
            inv.buyer_gstin,
            str(inv.grand_total),
            "SAFE_TO_FILE",
            "0.00",
            "[]",
            inv.model_dump_json(),
            "{}",
            10,
            "{}",
            0.0,
            1,
        ),
    )
    mem_conn.commit()


def run_evaluation(deterministic_only: bool = True, persist: bool = True) -> dict:
    """Execute all 40 benchmark cases and record Precision, Recall, F1, Citation & Hallucination metrics."""
    if not EVAL_DATASET_PATH.exists():
        generate_all()

    cases = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))
    db_conn = init_db()
    mem_conn = _create_isolated_eval_conn(db_conn)

    tp = fp = fn = 0
    exact_matches = 0
    exact_citation_matches = 0
    total_citations = 0
    hallucinated_citations = 0
    total_latency_ms = 0.0
    total_cost_usd = 0.0

    category_stats: dict[str, dict] = defaultdict(lambda: {"category": "", "total": 0, "passed": 0, "failed": 0})
    case_results: list[dict] = []

    try:
        for case in cases:
            inv = ExtractedInvoice.model_validate(case["invoice"])
            expected_rules = set(case["expected_rule_ids"])
            cat = case["category"]

            if case.get("seed_prior_audit"):
                _seed_prior_duplicate(mem_conn, inv, case["case_id"])

            t0 = time.perf_counter()
            violations = run_deterministic_audit(inv, mem_conn, current_audit_id=f"EVAL-RUN-{case['case_id']}")
            explanation, usage, is_grounded = generate_grounded_report(
                inv, violations, mock=deterministic_only
            )
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            total_latency_ms += elapsed_ms

            cost = estimate_cost_usd(usage.model, usage.input_tokens, usage.output_tokens)
            total_cost_usd += cost

            predicted_rules = {v.rule_id for v in violations}
            cited_rules = set(explanation.cited_rule_ids)

            tp += len(predicted_rules & expected_rules)
            fp += len(predicted_rules - expected_rules)
            fn += len(expected_rules - predicted_rules)

            passed = predicted_rules == expected_rules
            if passed:
                exact_matches += 1
            if cited_rules == expected_rules:
                exact_citation_matches += 1

            total_citations += len(explanation.cited_rule_ids)
            if not is_grounded:
                hallucinated_citations += 1

            category_stats[cat]["category"] = cat
            category_stats[cat]["total"] += 1
            if passed:
                category_stats[cat]["passed"] += 1
            else:
                category_stats[cat]["failed"] += 1

            case_results.append(
                {
                    "case_id": case["case_id"],
                    "category": cat,
                    "description": case["description"],
                    "invoice_number": inv.invoice_number,
                    "expected_rule_ids": sorted(expected_rules),
                    "predicted_rule_ids": sorted(predicted_rules),
                    "cited_rule_ids": explanation.cited_rule_ids,
                    "expected_verdict": case["expected_verdict"],
                    "predicted_verdict": explanation.verdict,
                    "passed": passed,
                    "latency_ms": round(elapsed_ms, 2),
                    "is_grounded_verified": is_grounded,
                }
            )

        precision = (tp / (tp + fp)) if (tp + fp) else 1.0
        recall = (tp / (tp + fn)) if (tp + fn) else 1.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 1.0
        n_cases = len(cases)
        error_detection_accuracy = exact_matches / n_cases if n_cases else 0.0
        exact_citation_accuracy = exact_citation_matches / n_cases if n_cases else 0.0
        hallucination_rate = (hallucinated_citations / total_citations) if total_citations else 0.0
        avg_latency_ms = total_latency_ms / n_cases if n_cases else 0.0
        avg_cost = total_cost_usd / n_cases if n_cases else 0.0

        summary = {
            "run_id": f"eval-{uuid.uuid4().hex[:8]}",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "mode": "deterministic-only" if deterministic_only else "full-llm",
            "total_cases": n_cases,
            "precision": round(precision * 100, 2),
            "recall": round(recall * 100, 2),
            "f1_score": round(f1 * 100, 2),
            "error_detection_accuracy": round(error_detection_accuracy * 100, 2),
            "exact_citation_accuracy": round(exact_citation_accuracy * 100, 2),
            "hallucination_rate": round(hallucination_rate * 100, 2),
            "avg_latency_ms": round(avg_latency_ms, 2),
            "total_cost_usd": round(total_cost_usd, 6),
            "avg_cost_per_invoice_usd": round(avg_cost, 6),
            "category_breakdown": list(category_stats.values()),
            "results": case_results,
        }

        if persist:
            db_conn.execute(
                """
                INSERT INTO eval_runs (
                    run_id, created_at, mode, total_cases, precision, recall, f1_score,
                    error_detection_accuracy, exact_citation_accuracy, hallucination_rate,
                    avg_latency_ms, total_cost_usd, avg_cost_per_invoice_usd,
                    category_breakdown_json, results_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    summary["run_id"],
                    summary["created_at"],
                    summary["mode"],
                    summary["total_cases"],
                    summary["precision"],
                    summary["recall"],
                    summary["f1_score"],
                    summary["error_detection_accuracy"],
                    summary["exact_citation_accuracy"],
                    summary["hallucination_rate"],
                    summary["avg_latency_ms"],
                    summary["total_cost_usd"],
                    summary["avg_cost_per_invoice_usd"],
                    json.dumps(summary["category_breakdown"]),
                    json.dumps(summary["results"]),
                ),
            )
            db_conn.commit()
        return summary
    finally:
        mem_conn.close()
        db_conn.close()


def format_markdown_report(summary: dict) -> str:
    lines = [
        f"### LedgerGuard 40-Invoice Evaluation Benchmark ({summary['mode']})",
        "",
        "| Metric | Result |",
        "| :--- | ---: |",
        f"| Total Cases | {summary['total_cases']} |",
        f"| Precision | {summary['precision']:.2f}% |",
        f"| Recall | {summary['recall']:.2f}% |",
        f"| F1 Score | {summary['f1_score']:.2f}% |",
        f"| Error Detection Accuracy | {summary['error_detection_accuracy']:.2f}% |",
        f"| Exact Citation Accuracy | {summary['exact_citation_accuracy']:.2f}% |",
        f"| Hallucination Rate | {summary['hallucination_rate']:.2f}% |",
        f"| Avg Latency (ms) | {summary['avg_latency_ms']:.2f} ms |",
        f"| Avg Cost / Invoice | ${summary['avg_cost_per_invoice_usd']:.6f} |",
        "",
        "| Category | Passed | Total |",
        "| :--- | ---: | ---: |",
    ]
    for cat in summary["category_breakdown"]:
        lines.append(f"| {cat['category']} | {cat['passed']} | {cat['total']} |")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run LedgerGuard 40-invoice benchmark.")
    parser.add_argument(
        "--deterministic-only",
        action="store_true",
        help="Run pure deterministic engine + mock advisor (fast offline mode).",
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Alias for --deterministic-only in test runs.",
    )
    args = parser.parse_args()
    fast_mode = bool(args.deterministic_only or args.mock)
    res = run_evaluation(deterministic_only=fast_mode, persist=True)
    print(format_markdown_report(res))
