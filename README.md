# LedgerGuard — GST & Supplier Invoice Compliance Workstation

Production-grade Indian B2B GST & Supplier Invoice Compliance Workstation built for the Homingo Hackathon (LLM Apps Track — C1: *"The $15-an-hour expert"*).

## Architecture

```
+-----------------------------------------------------------------------------+
|                        LedgerGuard React Workstation                        |
|  [Sidebar: 220px]   [Left: Invoice Ledger]   [Right: Audit Inspector]       |
|  - Workspace        - Header Metadata        - Verdict & Risk (INR)         |
|  - Audit History    - Line Items Table       - Expandable [GST-Rxx] Cards   |
|  - Rulebook           (Inline Diff Pills)    - Dispute Notice (Copy/CSV)    |
|  - Evidence (40x)   - Sample / PDF Dropzone  - Latency & Cost Telemetry     |
+--------------------------------------+--------------------------------------+
                                       | HTTP / JSON (FastAPI)
                                       v
+-----------------------------------------------------------------------------+
|                          FastAPI Backend (Python)                           |
|                                                                             |
|  [1] Extractor (PyMuPDF + gemini-4-hydrogen, thinking_level=low)            |
|      PDF text / PNG page render -> Strict Pydantic v2 ExtractedInvoice      |
|                                      |                                      |
|                                      v                                      |
|  [2] Deterministic Core (Pure Python Decimal + SQLite ledgerguard.db)       |
|      - GSTIN Regex, 37-State Map & Mod-36 Checksum (GST-R01, GST-R02)       |
|      - Intra (CGST+SGST) vs Inter-State (IGST) Routing (GST-R03)            |
|      - 35-Code HSN Tariff Lookup & Sec 17(5) ITC Check (GST-R04, R05, R11)  |
|      - Exact Decimal Line & Grand Total Math (GST-R06, GST-R07)             |
|      - Rule 46 Fields, Sec 16(4) Date, Duplicate & Threshold (R08-R10, R12) |
|                                      |                                      |
|                                      v                                      |
|  [3] Grounded Advisor (gemini-4-hydrogen, thinking_level=low)               |
|      - Receives ONLY Invoice + Failed SQLite Rule Rows                      |
|      - Hard Grounding Guardrail: Strips any unverified cited_rule_id (0%)   |
+-----------------------------------------------------------------------------+
```

## Setup Instructions....

### 1. Environment Configuration
```bash
cp .env.example .env
# Add your Gemini API key to .env:
# GEMINI_API_KEY=your_key_here
```

### 2. Backend Setup
```bash
pip install -r backend/requirements.txt
python backend/seed_data.py
pytest backend/test_rule_engine.py -v
uvicorn backend.main:app --reload --port 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## 40-Invoice Evaluation Benchmark (`--deterministic-only`)

| Metric | Result |
| :--- | ---: |
| Total Cases | 40 |
| Precision | 100.00% |
| Recall | 100.00% |
| F1 Score | 100.00% |
| Error Detection Accuracy | 100.00% |
| Exact Citation Accuracy | 100.00% |
| Hallucination Rate | 0.00% |
| Avg Latency (ms) | 0.51 ms |
| Avg Cost / Invoice | $0.000069 |

Run live LLM evaluation (requires `GEMINI_API_KEY`):
```bash
python backend/eval_runner.py
```
