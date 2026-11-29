import type {
  AuditHistoryItem,
  AuditResponse,
  EvalRunSummary,
  GstRule,
  HealthResponse,
  HsnRecord,
  SampleScenario,
} from '../types/audit';

export const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:8000';

export class LedgerGuardApiError extends Error {
  code: string;
  statusCode: number;
  retryAfterS: number | null;

  constructor(code: string, message: string, statusCode: number, retryAfterS: number | null = null) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.retryAfterS = retryAfterS;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, init);
  if (!res.ok) {
    let code = `HTTP_${res.status}`;
    let message = `Request failed (${res.status})`;
    let retryAfterS: number | null = null;
    try {
      const body = await res.json();
      if (body?.error) {
        code = body.error.code || code;
        message = body.error.message || message;
        retryAfterS = body.error.retry_after_s ?? null;
      } else if (body?.detail) {
        message = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // Ignore JSON parse error on non-JSON failure
    }
    throw new LedgerGuardApiError(code, message, res.status, retryAfterS);
  }
  return (await res.json()) as T;
}

export const apiClient = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),

  getSamples: () => requestJson<{ samples: SampleScenario[] }>('/api/samples'),

  runSampleAudit: (sampleId: string, signal?: AbortSignal) =>
    requestJson<AuditResponse>(`/api/audit/sample/${encodeURIComponent(sampleId)}`, {
      method: 'POST',
      signal,
    }),

  uploadInvoiceAudit: (file: File, signal?: AbortSignal) => {
    const form = new FormData();
    form.append('file', file);
    return requestJson<AuditResponse>('/api/audit/upload', {
      method: 'POST',
      body: form,
      signal,
    });
  },

  getAudits: (limit = 50) =>
    requestJson<{ audits: AuditHistoryItem[] }>(`/api/audits?limit=${limit}`),

  getAuditById: (auditId: string, signal?: AbortSignal) =>
    requestJson<AuditResponse>(`/api/audits/${encodeURIComponent(auditId)}`, { signal }),

  getExportCsvUrl: (auditId: string) =>
    `${API_BASE_URL}/api/audits/${encodeURIComponent(auditId)}/export.csv`,

  getSamplePdfUrl: (pdfUrl: string) => `${API_BASE_URL}${pdfUrl}`,

  getRules: () =>
    requestJson<{ gst_rules: GstRule[]; hsn_master: HsnRecord[] }>('/api/rules'),

  getLatestEval: () => requestJson<EvalRunSummary>('/api/eval/latest'),

  runEval: (mode: 'deterministic' | 'full') =>
    requestJson<EvalRunSummary>(`/api/eval/run?mode=${mode}`, {
      method: 'POST',
    }),
};
