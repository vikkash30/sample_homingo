import { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type { AuditResponse } from '../types/audit';
import { makeViolationKey } from './InvoiceLedgerPane';
import { ThreeComplianceOrb, type OrbStatus } from './ThreeComplianceOrb';

interface AuditInspectorPaneProps {
  audit: AuditResponse | null;
  loading: boolean;
  selectedViolationKey: string | null;
  onSelectViolation: (violationKey: string, fieldPath: string) => void;
}

const formatInr = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function AuditInspectorPane({
  audit,
  loading,
  selectedViolationKey,
  onSelectViolation,
}: AuditInspectorPaneProps) {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'findings' | 'dispute'>('findings');
  const [copied, setCopied] = useState(false);
  const [exportedCsv, setExportedCsv] = useState(false);
  const [show3d, setShow3d] = useState(true);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (audit && audit.violations.length > 0) {
      const firstKey = makeViolationKey(audit.violations[0]);
      setExpandedKeys({ [firstKey]: true });
    } else {
      setExpandedKeys({});
    }
    setActiveTab('findings');
  }, [audit?.audit_id]);

  useEffect(() => {
    if (!selectedViolationKey) return;
    setActiveTab('findings');
    setExpandedKeys((prev) => ({ ...prev, [selectedViolationKey]: true }));
    cardRefs.current[selectedViolationKey]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, [selectedViolationKey]);

  const orbStatus: OrbStatus = loading
    ? 'auditing'
    : audit
      ? audit.explanation.verdict
      : 'idle';

  if (loading) {
    return (
      <section className="bg-zinc-900/90 border border-zinc-800 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-zinc-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-7 space-y-2.5 animate-pulse">
            <div className="h-5 w-36 bg-zinc-800 rounded" />
            <div className="h-6 w-24 bg-zinc-800 rounded" />
            <div className="h-3.5 w-full bg-zinc-800/70 rounded" />
          </div>
          <div className="sm:col-span-5">
            <ThreeComplianceOrb status="auditing" className="h-32" compact />
          </div>
        </div>
        <div className="p-4 space-y-3 animate-pulse">
          <div className="h-10 w-full bg-zinc-800/70 rounded" />
          <div className="h-24 w-full bg-zinc-800/50 rounded" />
        </div>
      </section>
    );
  }

  if (!audit) {
    return (
      <section className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-5 space-y-4">
        <ThreeComplianceOrb status="idle" className="h-32" compact />
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Scale className="w-8 h-8 text-zinc-500 mb-3" strokeWidth={1.5} />
          <h2 className="text-sm font-semibold text-zinc-100">Audit Inspector Ready</h2>
          <p className="text-[13px] text-zinc-400 mt-1 max-w-sm">
            Run an audit to inspect deterministic rule violations, statutory [GST-Rxx] citations,
            and draft a grounded vendor dispute notice.
          </p>
        </div>
      </section>
    );
  }

  const { explanation, violations } = audit;
  const totalRiskInr = violations.reduce((sum, v) => sum + Number(v.financial_impact_inr || 0), 0);
  const modelUsed = audit.model_used || audit.token_usage.model || 'Rule Engine Verified';
  const hasLlmTokens = audit.token_usage.total_tokens > 0;

  const telemetryLabel = hasLlmTokens
    ? `${modelUsed} • ${audit.token_usage.total_tokens} tok • ${audit.latency_ms}ms • ${
        audit.is_grounded_verified ? 'Citations Verified' : 'Unverified Citation Stripped'
      }`
    : modelUsed.includes('Fallback')
      ? `${modelUsed} • ${audit.latency_ms}ms (0 LLM tok)`
      : `Rule Engine Verified • ${audit.latency_ms}ms (0 LLM tok)`;

  const verdictStyles = {
    SAFE_TO_FILE: {
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-400',
      border: 'border-emerald-500/30',
      label: 'SAFE TO FILE',
      Icon: CheckCircle2,
    },
    FIX_REQUIRED: {
      bg: 'bg-amber-500/10',
      text: 'text-amber-400',
      border: 'border-amber-500/30',
      label: 'FIX REQUIRED',
      Icon: AlertTriangle,
    },
    ESCALATE_TO_CA: {
      bg: 'bg-rose-500/10',
      text: 'text-rose-400',
      border: 'border-rose-500/30',
      label: 'ESCALATE TO CA',
      Icon: AlertOctagon,
    },
  }[explanation.verdict];

  const VerdictIcon = verdictStyles.Icon;

  const handleCopyDispute = async () => {
    try {
      await navigator.clipboard.writeText(explanation.vendor_dispute_message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <section className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg overflow-hidden flex flex-col">
      {/* Verdict Status Banner + Compact 3D Telemetry Orb */}
      <div className={`px-4 py-3.5 border-b border-zinc-800 ${verdictStyles.bg}`}>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className={show3d ? 'sm:col-span-7 space-y-2' : 'sm:col-span-12 space-y-2'}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <VerdictIcon
                  className={`w-5 h-5 shrink-0 ${verdictStyles.text}`}
                  strokeWidth={2}
                />
                <div>
                  <div className={`text-[13px] font-bold tracking-tight ${verdictStyles.text}`}>
                    {verdictStyles.label}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-zinc-400">
                    {audit.audit_id}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  ITC Risk
                </div>
                <div className={`font-mono-tabular text-base font-semibold ${verdictStyles.text}`}>
                  {formatInr(totalRiskInr)}
                </div>
              </div>
            </div>

            <p className="text-[12px] text-zinc-200 leading-relaxed">
              {explanation.executive_summary}
            </p>
          </div>

          {show3d && (
            <div className="sm:col-span-5">
              <ThreeComplianceOrb status={orbStatus} className="h-32" compact />
            </div>
          )}
        </div>
      </div>

      {/* Telemetry, 3D Toggle & Export Bar */}
      <div className="px-4 py-2 border-b border-zinc-800 bg-zinc-950/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-300 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900 font-mono-tabular truncate max-w-full">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{telemetryLabel}</span>
          </span>
          {hasLlmTokens && (
            <span className="px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900 font-mono-tabular whitespace-nowrap">
              ${audit.estimated_cost_usd.toFixed(5)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShow3d((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-800 bg-zinc-900 text-[11px] font-medium text-zinc-400 hover:text-zinc-100 hover:border-zinc-700 transition-colors"
            title={show3d ? 'Hide 3D telemetry' : 'Show 3D telemetry'}
          >
            {show3d ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            <span>3D</span>
          </button>

          <a
            href={apiClient.getExportCsvUrl(audit.audit_id)}
            onClick={() => {
              setExportedCsv(true);
              window.setTimeout(() => setExportedCsv(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-zinc-800 bg-zinc-900 text-[12px] font-medium text-zinc-100 hover:border-zinc-700 hover:bg-zinc-800 whitespace-nowrap transition-colors duration-150"
          >
            {exportedCsv ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
            {exportedCsv ? 'Exported' : 'Export CSV'}
          </a>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="px-4 pt-2 border-b border-zinc-800 flex items-center gap-1 bg-zinc-900/90">
        <button
          type="button"
          onClick={() => setActiveTab('findings')}
          className={`px-3 py-2 text-[13px] font-medium border-b-2 transition-colors duration-150 ${
            activeTab === 'findings'
              ? 'border-zinc-100 text-zinc-100'
              : 'border-transparent text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Rule Violations ({violations.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('dispute')}
          className={`px-3 py-2 text-[13px] font-medium border-b-2 transition-colors duration-150 ${
            activeTab === 'dispute'
              ? 'border-zinc-100 text-zinc-100'
              : 'border-transparent text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Vendor Dispute Notice
        </button>
      </div>

      {/* Tab Content */}
      <div className="p-4 space-y-3">
        {activeTab === 'findings' ? (
          violations.length === 0 ? (
            <div className="rounded-md border border-zinc-800 bg-zinc-950/80 px-3.5 py-3 flex items-center justify-between gap-2 text-[12px] text-zinc-300">
              <span>12/12 SQLite GST, HSN tariff, tax-routing & Decimal math checks passed.</span>
              <span className="font-mono-tabular font-semibold text-emerald-400 whitespace-nowrap">
                0 VIOLATIONS
              </span>
            </div>
          ) : (
            violations.map((v, idx) => {
              const vKey = makeViolationKey(v);
              const isOpen = !!expandedKeys[vKey];
              const isHighlighted = selectedViolationKey === vKey;
              const advExp = explanation.violation_explanations.find(
                (e) => e.rule_id === v.rule_id,
              );
              return (
                <div
                  key={`${vKey}-${idx}`}
                  ref={(el) => {
                    cardRefs.current[vKey] = el;
                  }}
                  className={`rounded-md border bg-zinc-950/70 overflow-hidden transition-all duration-150 ${
                    isHighlighted
                      ? 'border-sky-400 ring-1 ring-sky-400/50'
                      : 'border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedKeys((prev) => ({ ...prev, [vKey]: !prev[vKey] }));
                      onSelectViolation(vKey, v.field_path);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-zinc-900 transition-colors duration-150"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                      <span
                        className={`font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                          v.severity === 'CRITICAL'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        [{v.rule_id}]
                      </span>
                      <span className="text-[13px] font-medium text-zinc-100 truncate">
                        {v.rule_title}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[12px] font-semibold text-zinc-100 whitespace-nowrap shrink-0">
                      {formatInr(v.financial_impact_inr)}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-2.5 border-t border-zinc-800 bg-zinc-950 space-y-2.5 text-[12px]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="rounded border border-zinc-800 bg-zinc-900/90 p-2">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                            Expected Statutory Value
                          </div>
                          <div className="font-mono-tabular text-emerald-400 mt-0.5 break-words">
                            {v.expected_value}
                          </div>
                        </div>
                        <div className="rounded border border-zinc-800 bg-zinc-900/90 p-2">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                            Actual Invoice Value
                          </div>
                          <div className="font-mono-tabular text-rose-400 mt-0.5 break-words">
                            {v.actual_value}
                          </div>
                        </div>
                      </div>

                      {advExp && (
                        <div className="rounded border border-zinc-800 bg-zinc-900/90 p-2.5 space-y-1">
                          <div className="text-zinc-200">{advExp.summary}</div>
                          <div className="text-zinc-400">
                            <span className="font-semibold text-zinc-100">Clerk Action: </span>
                            {advExp.clerk_action}
                          </div>
                        </div>
                      )}

                      <div className="rounded border border-zinc-800 bg-zinc-900/90 p-2.5">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
                          Verbatim SQLite Statutory Excerpt
                        </div>
                        <p className="text-zinc-300 leading-relaxed">{v.legal_excerpt}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                WhatsApp / Email Correction Notice
              </div>
              <button
                type="button"
                onClick={handleCopyDispute}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-500 text-white text-[12px] font-semibold shadow-card hover:bg-zinc-200 transition-colors duration-150"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? 'Copied' : 'Copy Dispute Letter'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-zinc-200 bg-zinc-950 border border-zinc-800 rounded-md p-3.5">
              {explanation.vendor_dispute_message}
            </pre>
            {explanation.cited_rule_ids.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                <span>Grounded Citations:</span>
                {explanation.cited_rule_ids.map((rid) => (
                  <span
                    key={rid}
                    className="font-mono-tabular px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-950 text-zinc-200"
                  >
                    {rid}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
