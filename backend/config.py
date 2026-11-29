"""Configuration, model fallback chain, shared Gemini caller, and Indian GST state mappings."""

from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any, Type

from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

# Load .env from project root or backend directory
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BASE_DIR / ".env")

DB_PATH = Path(os.getenv("LEDGERGUARD_DB_PATH", str(BASE_DIR / "ledgerguard.db")))
SAMPLE_PDF_DIR = BASE_DIR / "sample_pdfs"
EVAL_DATASET_PATH = BASE_DIR / "eval_dataset.json"

# Strict Late-2026 Gemini model policy & ordered free-tier fallback chain
DEFAULT_MODEL = os.getenv("DEFAULT_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
FALLBACK_MODEL = os.getenv("FALLBACK_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
MODEL_FALLBACK_CHAIN: list[str] = list(
    dict.fromkeys(
        [
            DEFAULT_MODEL,
            FALLBACK_MODEL,
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.1-flash-lite",
        ]
    )
)

EXTRACTION_THINKING_LEVEL = "low"
ADVISOR_THINKING_LEVEL = "low"

# Approximate pricing (USD per 1M tokens) for telemetry display
MODEL_PRICING_PER_1M: dict[str, dict[str, float]] = {
    "gemini-4-hydrogen": {"input": 0.15, "output": 0.60},
    "gemini-3.5-flash-lite": {"input": 0.075, "output": 0.30},
    "gemini-3.8-flash": {"input": 0.10, "output": 0.40},
    "gemini-3.1-flash-lite": {"input": 0.075, "output": 0.30},
}

# Complete 37 Indian State and Union Territory GST codes (01-27, 29-38)
GST_STATE_CODES: dict[str, str] = {
    "01": "Jammu and Kashmir",
    "02": "Himachal Pradesh",
    "03": "Punjab",
    "04": "Chandigarh",
    "05": "Uttarakhand",
    "06": "Haryana",
    "07": "Delhi",
    "08": "Rajasthan",
    "09": "Uttar Pradesh",
    "10": "Bihar",
    "11": "Sikkim",
    "12": "Arunachal Pradesh",
    "13": "Nagaland",
    "14": "Manipur",
    "15": "Mizoram",
    "16": "Tripura",
    "17": "Meghalaya",
    "18": "Assam",
    "19": "West Bengal",
    "20": "Jharkhand",
    "21": "Odisha",
    "22": "Chhattisgarh",
    "23": "Madhya Pradesh",
    "24": "Gujarat",
    "25": "Daman and Diu",
    "26": "Dadra and Nagar Haveli and Daman and Diu",
    "27": "Maharashtra",
    "29": "Karnataka",
    "30": "Goa",
    "31": "Lakshadweep",
    "32": "Kerala",
    "33": "Tamil Nadu",
    "34": "Puducherry",
    "35": "Andaman and Nicobar Islands",
    "36": "Telangana",
    "37": "Andhra Pradesh",
    "38": "Ladakh",
}

STATE_NAME_TO_CODE: dict[str, str] = {
    name.lower(): code for code, name in GST_STATE_CODES.items()
}
STATE_NAME_TO_CODE.update(
    {
        "j&k": "01",
        "jammu & kashmir": "01",
        "delhi ncr": "07",
        "new delhi": "07",
        "nct of delhi": "07",
        "orissa": "21",
        "pondicherry": "34",
        "daman & diu": "25",
        "dadra & nagar haveli": "26",
        "a&n islands": "35",
        "andaman & nicobar": "35",
        "telengana": "36",
        "andhra": "37",
        "bengal": "19",
        "maharastra": "27",
    }
)


class LedgerGuardLLMError(Exception):
    """Structured error surfaced when GEMINI_API_KEY is missing or API hits 429/503 failure."""

    def __init__(self, code: str, message: str, status_code: int = 503, retry_after_s: int | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.retry_after_s = retry_after_s

    def to_dict(self) -> dict:
        return {
            "error": {
                "code": self.code,
                "message": self.message,
                "status_code": self.status_code,
                "retry_after_s": self.retry_after_s,
            }
        }


def get_gemini_api_key() -> str:
    """Return GEMINI_API_KEY from environment or raise a clean structured error."""
    load_dotenv(PROJECT_ROOT / ".env")
    load_dotenv(BASE_DIR / ".env")
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key:
        raise LedgerGuardLLMError(
            code="MISSING_GEMINI_API_KEY",
            message=(
                "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY=<your-key> to .env "
                "before running live LLM extraction or drafting."
            ),
            status_code=400,
        )
    return key


def estimate_cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    """Compute estimated USD cost from token counts."""
    if input_tokens == 0 and output_tokens == 0:
        return 0.0
    rates = MODEL_PRICING_PER_1M.get(model, MODEL_PRICING_PER_1M["gemini-4-hydrogen"])
    cost = (input_tokens / 1_000_000) * rates["input"] + (output_tokens / 1_000_000) * rates["output"]
    return round(cost, 6)


def _is_transient_llm_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        token in msg
        for token in (
            "503",
            "unavailable",
            "429",
            "resource_exhausted",
            "rate limit",
            "quota",
            "500",
            "504",
            "internal",
            "deadline_exceeded",
            "overloaded",
            "timeout",
        )
    )


def _is_model_not_found_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "404" in msg or "not_found" in msg or "is not found" in msg


def _is_rate_limit_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "429" in msg or "resource_exhausted" in msg or "rate limit" in msg or "quota" in msg


def call_gemini_with_fallback(
    *,
    api_key: str,
    contents: Any,
    response_schema: Type[BaseModel],
    thinking_level: str = "low",
    fallback_chain: list[str] | None = None,
    retry_delay_s: float = 1.0,
) -> tuple[BaseModel, dict[str, Any], str]:
    """Call Gemini structured generation across MODEL_FALLBACK_CHAIN with 1x retry per transient error."""
    chain = fallback_chain or MODEL_FALLBACK_CHAIN
    client = genai.Client(api_key=api_key)
    level_enum = getattr(types.ThinkingLevel, thinking_level.upper(), types.ThinkingLevel.LOW)
    config = types.GenerateContentConfig(
        thinking_config=types.ThinkingConfig(thinking_level=level_enum),
        response_mime_type="application/json",
        response_schema=response_schema,
    )

    last_exc: Exception | None = None
    saw_rate_limit = False

    for model_name in chain:
        attempts = 0
        while attempts < 2:
            attempts += 1
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                )
                parsed = getattr(response, "parsed", None)
                if parsed is None:
                    parsed = response_schema.model_validate_json((response.text or "").strip())
                elif not isinstance(parsed, response_schema):
                    parsed = response_schema.model_validate(parsed)

                usage_meta = getattr(response, "usage_metadata", None)
                in_tok = int(getattr(usage_meta, "prompt_token_count", 0) or 0)
                out_tok = int(getattr(usage_meta, "candidates_token_count", 0) or 0)
                tot_tok = in_tok + out_tok or int(getattr(usage_meta, "total_token_count", 0) or 0)
                usage = {
                    "input_tokens": in_tok,
                    "output_tokens": out_tok,
                    "total_tokens": tot_tok,
                    "model": model_name,
                }
                return parsed, usage, model_name
            except Exception as exc:
                last_exc = exc
                if _is_rate_limit_error(exc):
                    saw_rate_limit = True
                if _is_model_not_found_error(exc):
                    # Immediately advance to next model in chain
                    break
                if _is_transient_llm_error(exc) and attempts == 1:
                    time.sleep(retry_delay_s)
                    continue
                if _is_transient_llm_error(exc):
                    # Exhausted 1 retry on this model; advance immediately
                    break
                # Non-transient client error (e.g. invalid API key / bad payload)
                raise LedgerGuardLLMError(
                    code="LLM_REQUEST_FAILED",
                    message=f"Gemini request failed on {model_name}: {exc}",
                    status_code=502,
                ) from exc

    if saw_rate_limit:
        raise LedgerGuardLLMError(
            code="RATE_LIMIT_429",
            message=f"All models in fallback chain ({', '.join(chain)}) hit 429 rate limit: {last_exc}",
            status_code=429,
            retry_after_s=30,
        ) from last_exc

    raise LedgerGuardLLMError(
        code="LLM_UNAVAILABLE_503",
        message=f"All models in fallback chain ({', '.join(chain)}) unavailable: {last_exc}",
        status_code=503,
        retry_after_s=10,
    ) from last_exc
