import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowUpRight, FileUp, RotateCcw, UploadCloud, X } from 'lucide-react';
import { apiClient, LedgerGuardApiError } from './api/client';
import { ArchitectureStackView } from './components/ArchitectureStackView';
import { AuditInspectorPane } from './components/AuditInspectorPane';
import { BenchmarkView } from './components/BenchmarkView';
import { InvoiceLedgerPane } from './components/InvoiceLedgerPane';
import { PipelineStepper } from './components/PipelineStepper';
import { RulebookView } from './components/RulebookView';
import { SampleSwitcher } from './components/SampleSwitcher';
import { type NavTab, Sidebar } from './components/Sidebar';
import type {
  AuditHistoryItem,
  AuditResponse,
  EvalRunSummary,
  GstRule,
  HealthResponse,
  HsnRecord,
  SampleScenario,
} from './types/audit';

type PendingAction =
  | { type: 'sample'; sampleId: string }
  | { type: 'upload'; file: File }
  | { type: 'history'; auditId: string };

const formatTimestamp = (iso: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 19);
  return d.toLocaleTimeString('en-GB', { hour12: false });
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('workspace');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean>(false);
  const [samples, setSamples] = useState<SampleScenario[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string>('sample_01_clean');
  const [currentAudit, setCurrentAudit] = useState<AuditResponse | null>(null);
  const [auditHistory, setAuditHistory] = useState<AuditHistoryItem[]>([]);
  const [rules, setRules] = useState<GstRule[]>([]);
  const [hsnMaster, setHsnMaster] = useState<HsnRecord[]>([]);
  const [evalRun, setEvalRun] = useState<EvalRunSummary | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [runningEval, setRunningEval] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<{ code: string; message: string } | null>(null);

  // Cross-pane click-to-highlight state
  const [selectedViolationKey, setSelectedViolationKey] = useState<string | null>(null);
  const [highlightedField, setHighlightedField] = useState<string | null>(null);

  const modalFileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);
  const lastActionRef = useRef<PendingAction | null>(null);

  const refreshHistory = useCallback(async () => {
    try {
      const res = await apiClient.getAudits(50);
      setAuditHistory(res.audits);
    } catch {
      // Ignore background refresh error
    }
  }, []);

  const executeAuditRequest = useCallback(
    async (action: PendingAction) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqSeq = ++requestIdRef.current;
      lastActionRef.current = action;

      setActiveTab('workspace');
      setErrorBanner(null);
      setSelectedViolationKey(null);
      setHighlightedField(null);
      setCurrentAudit(null);
      setIsAuditing(true);

      try {
        let res: AuditResponse;
        if (action.type === 'sample') {
          res = await apiClient.runSampleAudit(action.sampleId, controller.signal);
        } else if (action.type === 'upload') {
          res = await apiClient.uploadInvoiceAudit(action.file, controller.signal);
        } else {
          res = await apiClient.getAuditById(action.auditId, controller.signal);
        }

        if (reqSeq !== requestIdRef.current || controller.signal.aborted) {
          return;
        }
        setCurrentAudit(res);
        setApiOnline(true);
        await refreshHistory();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (reqSeq !== requestIdRef.current) {
          return;
        }
        if (err instanceof LedgerGuardApiError) {
          setErrorBanner({ code: err.code, message: err.message });
        } else {
          setErrorBanner({
            code: 'NETWORK_ERROR',
            message: err instanceof Error ? err.message : 'Audit request failed',
          });
        }
      } finally {
        if (reqSeq === requestIdRef.current) {
          setIsAuditing(false);
        }
      }
    },
    [refreshHistory],
  );

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const [h, s, r, ev, hist] = await Promise.all([
          apiClient.getHealth(),
          apiClient.getSamples(),
          apiClient.getRules(),
          apiClient.getLatestEval(),
          apiClient.getAudits(50),
        ]);
        if (!active) return;
        setHealth(h);
        setApiOnline(true);
        setSamples(s.samples);
        setRules(r.gst_rules);
        setHsnMaster(r.hsn_master);
        setEvalRun(ev);
        setAuditHistory(hist.audits);

        if (s.samples.length > 0) {
          const initialId = s.samples[0].sample_id;
          setSelectedSampleId(initialId);
          await executeAuditRequest({ type: 'sample', sampleId: initialId });
        }
      } catch (err) {
        if (!active) return;
        setApiOnline(false);
        setIsAuditing(false);
        const msg = err instanceof Error ? err.message : 'Unable to reach LedgerGuard backend API';
        setErrorBanner({ code: 'BACKEND_UNREACHABLE', message: msg });
      }
    };
    bootstrap();
    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, [executeAuditRequest]);

  const handleRunSample = (sampleId: string) => {
    void executeAuditRequest({ type: 'sample', sampleId });
  };

  const handleUploadFile = (file: File) => {
    setUploadModalOpen(false);
    setIsDraggingFile(false);
    void executeAuditRequest({ type: 'upload', file });
  };

  const handleLoadHistoricalAudit = (auditId: string) => {
    void executeAuditRequest({ type: 'history', auditId });
  };

  const handleRetryAudit = () => {
    if (lastActionRef.current) {
      void executeAuditRequest(lastActionRef.current);
    } else {
      void executeAuditRequest({ type: 'sample', sampleId: selectedSampleId });
    }
  };

  const handleSelectViolation = useCallback((violationKey: string, fieldPath: string) => {
    setSelectedViolationKey(violationKey);
    setHighlightedField(fieldPath);
  }, []);

  const handleRunEval = async (mode: 'deterministic' | 'full') => {
    setErrorBanner(null);
    setRunningEval(true);
    try {
      const res = await apiClient.runEval(mode);
      setEvalRun(res);
    } catch (err) {
      if (err instanceof LedgerGuardApiError) {
        setErrorBanner({ code: err.code, message: err.message });
      } else {
        setErrorBanner({
          code: 'EVAL_ERROR',
          message: err instanceof Error ? err.message : 'Benchmark execution failed',
        });
      }
    } finally {
      setRunningEval(false);
    }
  };

  const tabTitleMap: Record<NavTab, string> = {
    workspace: 'Audit Workstation',
    history: 'Audit History',
    rulebook: 'Rulebook Explorer',
    evidence: 'Evidence Benchmark',
    stack: 'Tech Stack & Architecture',
  };

  const activeInvoiceLabel =
    activeTab === 'workspace' && currentAudit
      ? `${currentAudit.invoice.invoice_number} • ${currentAudit.invoice.supplier_name}`
      : undefined;

  return (
    <div className="min-h-screen flex bg-[#1E1B3A] text-zinc-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        health={health}
        apiOnline={apiOnline}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <SampleSwitcher
          title={tabTitleMap[activeTab]}
          invoiceLabel={activeInvoiceLabel}
          samples={samples}
          selectedSampleId={selectedSampleId}
          onSelectSample={setSelectedSampleId}
          onRunSample={handleRunSample}
          onOpenUploadModal={() => setUploadModalOpen(true)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          loading={isAuditing}
        />

        {errorBanner && (
          <div className="mx-5 mt-3 rounded-md border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[13px] text-rose-300 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <div className="min-w-0">
                <span className="font-mono-tabular font-semibold text-rose-400 mr-2">
                  [{errorBanner.code}]
                </span>
                <span>{errorBanner.message}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRetryAudit}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-500 text-white text-[12px] font-semibold shadow-card hover:bg-zinc-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Audit
              </button>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="p-1 text-rose-300 hover:text-zinc-100"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0">
          {activeTab === 'workspace' && (
            <div className="p-4 lg:p-5 flex flex-col gap-3.5 lg:h-[calc(100vh-56px)] lg:overflow-hidden">
              {/* Sample Pills + Animated 4-Stage Pipeline Stepper */}
              <div className="space-y-2.5 shrink-0">
                {samples.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mr-1">
                        Quick Samples
                      </span>
                      {samples.map((s) => {
                        const isActive = selectedSampleId === s.sample_id;
                        return (
                          <button
                            key={s.sample_id}
                            type="button"
                            onClick={() => {
                              setSelectedSampleId(s.sample_id);
                              handleRunSample(s.sample_id);
                            }}
                            className={`px-2.5 py-1 rounded-md border text-[12px] font-medium whitespace-nowrap transition-all duration-150 ${
                              isActive
                                ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                                : 'border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100'
                            }`}
                          >
                            {s.category}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-zinc-700 bg-zinc-900/60 text-[11px] text-zinc-300 hover:border-sky-500/50 hover:text-zinc-100 transition-colors"
                    >
                      <FileUp className="w-3.5 h-3.5 text-sky-400" />
                      Drop PDF / Image / JSON
                    </button>
                  </div>
                )}

                <PipelineStepper
                  isAuditing={isAuditing}
                  audit={currentAudit}
                  hasError={Boolean(errorBanner)}
                />
              </div>

              {/* Split-Pane Desktop Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-0">
                <div className="lg:col-span-7 lg:h-full lg:overflow-y-auto lg:pr-1">
                  <InvoiceLedgerPane
                    invoice={currentAudit?.invoice ?? null}
                    violations={currentAudit?.violations ?? []}
                    sourceFilename={currentAudit?.source_filename ?? ''}
                    loading={isAuditing}
                    highlightedField={highlightedField}
                    selectedViolationKey={selectedViolationKey}
                    onSelectViolation={handleSelectViolation}
                  />
                </div>
                <div className="lg:col-span-5 lg:h-full lg:overflow-y-auto lg:pr-1">
                  <AuditInspectorPane
                    audit={currentAudit}
                    loading={isAuditing}
                    selectedViolationKey={selectedViolationKey}
                    onSelectViolation={handleSelectViolation}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="p-5 space-y-4 max-w-7xl mx-auto">
              <div>
                <h2 className="text-lg font-semibold text-zinc-100">Audit Queue History</h2>
                <p className="text-[13px] text-zinc-400">
                  Persisted SQLite audit runs (audit_logs). Click any entry to inspect line items
                  and statutory citations.
                </p>
              </div>
              <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-950/70">
                        <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Time
                        </th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Audit ID
                        </th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Invoice No
                        </th>
                        <th className="py-2.5 px-3 min-w-[200px] text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Supplier
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Grand Total
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          ITC Risk
                        </th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Verdict
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800 text-[13px]">
                      {auditHistory.map((item) => (
                        <tr key={item.audit_id} className="hover:bg-zinc-800/40">
                          <td className="py-2.5 px-3 font-mono-tabular text-[12px] text-zinc-400 whitespace-nowrap">
                            {formatTimestamp(item.created_at)}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-[12px] font-medium text-zinc-100 whitespace-nowrap">
                            {item.audit_id.slice(0, 12)}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-zinc-300 whitespace-nowrap">
                            {item.invoice_number}
                          </td>
                          <td className="py-2.5 px-3 text-zinc-100 min-w-[200px] truncate max-w-[260px]">
                            {item.supplier_name}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-zinc-100 whitespace-nowrap">
                            ₹{item.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-zinc-300 whitespace-nowrap">
                            ₹
                            {item.total_risk_inr.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                            })}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                                item.verdict === 'SAFE_TO_FILE'
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                  : item.verdict === 'FIX_REQUIRED'
                                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                    : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              }`}
                            >
                              {item.verdict}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleLoadHistoricalAudit(item.audit_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-800 bg-zinc-950 text-[12px] font-medium text-zinc-100 hover:border-zinc-700 hover:bg-zinc-800 whitespace-nowrap"
                            >
                              Inspect
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'rulebook' && <RulebookView rules={rules} hsnMaster={hsnMaster} />}

          {activeTab === 'evidence' && (
            <BenchmarkView evalRun={evalRun} onRunEval={handleRunEval} running={runningEval} />
          )}

          {activeTab === 'stack' && (
            <ArchitectureStackView health={health} apiOnline={apiOnline} />
          )}
        </main>
      </div>

      {/* Interactive Drag-and-Drop PDF Upload Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-indigo-950/30 backdrop-blur-sm"
            onClick={() => setUploadModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-zinc-800 bg-white shadow-raised p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Upload Supplier Tax Invoice
                </h2>
                <p className="text-[12px] text-zinc-400 mt-0.5">
                  PyMuPDF extracts text or renders scanned PDFs for Gemini extraction + SQLite audit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                aria-label="Close upload modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleUploadFile(dropped);
              }}
              onClick={() => modalFileInputRef.current?.click()}
              className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-all duration-150 ${
                isDraggingFile
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-zinc-700 bg-zinc-950/80 hover:border-zinc-500'
              }`}
            >
              <input
                ref={modalFileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.json"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) handleUploadFile(chosen);
                  e.target.value = '';
                }}
              />
              <UploadCloud
                className={`w-9 h-9 mx-auto mb-3 ${
                  isDraggingFile ? 'text-sky-400' : 'text-zinc-400'
                }`}
                strokeWidth={1.5}
              />
              <div className="text-[13px] font-medium text-zinc-100">
                Drop your invoice file here, or click to browse
              </div>
              <div className="font-mono-tabular text-[11px] text-zinc-500 mt-1.5">
                Supported: .PDF, .PNG, .JPG, .WEBP, .JSON
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
