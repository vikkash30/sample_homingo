"""SQLite database initialization and connection helpers for LedgerGuard."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from backend.config import DB_PATH


def get_connection(db_path: Path | str | None = None) -> sqlite3.Connection:
    """Open a SQLite connection with row_factory enabled."""
    target = Path(db_path) if db_path is not None else DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Path | str | None = None) -> sqlite3.Connection:
    """Create all required tables (`hsn_master`, `gst_rules`, `audit_logs`, `eval_runs`)."""
    conn = get_connection(db_path)
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS hsn_master (
            hsn_code TEXT PRIMARY KEY,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            gst_rate REAL NOT NULL,
            cgst_rate REAL NOT NULL,
            sgst_rate REAL NOT NULL,
            igst_rate REAL NOT NULL,
            effective_from TEXT NOT NULL,
            itc_eligible INTEGER NOT NULL DEFAULT 1,
            itc_notes TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS gst_rules (
            rule_id TEXT PRIMARY KEY,
            rule_title TEXT NOT NULL,
            category TEXT NOT NULL,
            severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'WARNING')),
            condition_summary TEXT NOT NULL,
            legal_excerpt TEXT NOT NULL,
            source_section TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            audit_id TEXT PRIMARY KEY,
            created_at TEXT NOT NULL,
            source_filename TEXT NOT NULL,
            source_type TEXT NOT NULL,
            invoice_number TEXT NOT NULL,
            invoice_date TEXT NOT NULL,
            supplier_name TEXT NOT NULL,
            supplier_gstin TEXT NOT NULL,
            buyer_gstin TEXT NOT NULL,
            grand_total TEXT NOT NULL,
            verdict TEXT NOT NULL,
            total_risk_inr TEXT NOT NULL,
            violations_json TEXT NOT NULL,
            invoice_json TEXT NOT NULL,
            explanation_json TEXT NOT NULL,
            latency_ms INTEGER NOT NULL,
            token_usage_json TEXT NOT NULL,
            estimated_cost_usd REAL NOT NULL,
            is_grounded_verified INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS eval_runs (
            run_id TEXT PRIMARY KEY,
            created_at TEXT NOT NULL,
            mode TEXT NOT NULL,
            total_cases INTEGER NOT NULL,
            precision REAL NOT NULL,
            recall REAL NOT NULL,
            f1_score REAL NOT NULL,
            error_detection_accuracy REAL NOT NULL,
            exact_citation_accuracy REAL NOT NULL,
            hallucination_rate REAL NOT NULL,
            avg_latency_ms REAL NOT NULL,
            total_cost_usd REAL NOT NULL,
            avg_cost_per_invoice_usd REAL NOT NULL,
            category_breakdown_json TEXT NOT NULL,
            results_json TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_audit_logs_invoice_supplier
            ON audit_logs (supplier_gstin, invoice_number);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_created
            ON audit_logs (created_at DESC);
        """
    )
    conn.commit()
    return conn
