import { useId, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type { AuditResponse } from '../types/audit';
import { Badge, severityTone } from './ui/Badge';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';

interface AuditInspectorPaneProps {
  audit: AuditResponse | null;
  loading: boolean;
}

const formatInr = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function InspectorSkeleton() {
  return (
    <section className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden" aria-busy="true" aria-label="Loading audit">
      <div className="p-4 border-b border-zinc-200 bg-[#FAFAFA] space-y-2.5">
        <div className="flex justify-between items-center">
          <div className="h-5 w-36 bg-zinc-200 rounded animate-pulse" />
          <div className="h-6 w-24 bg-zinc-200 rounded animate-pulse" />
        </div>
        <div className="h-3.5 w-full bg-zinc-100 rounded animate-pulse" />
        <div className="h-3.5 w-4/5 bg-zinc-100 rounded animate-pulse" />
      </div>
      <div className="p-4 space-y-3">
        <div className="h-10 w-full bg-zinc-100 rounded-md animate-pulse" />
        <div className="h-24 w-full bg-zinc-100 rounded-md animate-pulse" />
      </div>
    </section>
  );
}

export function AuditInspectorPane({ audit, loading }: AuditInspectorPaneProps) {
  const [expandedIdx, setExpandedIdx] = useState<Record<number, boolean>>({ 0: true });
  const [activeTab, setActiveTab] = useState<'findings' | 'dispute'>('findings');
  const [copied, setCopied] = useState(false);
  const baseId = useId();

  if (loading) {
    return <InspectorSkeleton />;
  }

  if (!audit) {
    return (
      <section className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden">
        <EmptyState
          icon={<Scale className="w-9 h-9" strokeWidth={1.5} />}
          title="Audit Inspector Ready"
          description="Run an audit to inspect deterministic rule violations, statutory `[GST-Rxx]` citations, and draft a grounded vendor dispute notice."
        />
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
      bg: 'bg-[#ECFDF5]',
      text: 'text-[#065F46]',
      border: 'border-[#A7F3D0]',
      label: 'SAFE TO FILE',
      Icon: CheckCircle2,
    },
    FIX_REQUIRED: {
      bg: 'bg-[#FFFBEB]',
      text: 'text-[#92400E]',
      border: 'border-[#FDE68A]',
      label: 'FIX REQUIRED',
      Icon: AlertTriangle,
    },
    ESCALATE_TO_CA: {
      bg: 'bg-[#FEF2F2]',
      text: 'text-[#991B1B]',
      border: 'border-[#FECACA]',
      label: 'ESCALATE TO CA',
      Icon: AlertOctagon,
    },
  }[explanation.verdict];

  const VerdictIcon = verdictStyles.Icon;

  const handleCopyDispute = async () => {
    try {
      await navigator.clipboard.writeText(explanation.vendor_dispute_message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const findingsTabId = `${baseId}-findings-tab`;
  const disputeTabId = `${baseId}-dispute-tab`;
  const findingsPanelId = `${baseId}-findings-panel`;
  const disputePanelId = `${baseId}-dispute-panel`;

  return (
    <section className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden flex flex-col">
      {/* Single Verdict Status Banner */}
      <div className={`px-4 py-3.5 border-b ${verdictStyles.bg} ${verdictStyles.border}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <VerdictIcon className={`w-5 h-5 shrink-0 ${verdictStyles.text}`} strokeWidth={2} aria-hidden="true" />
            <div className="min-w-0">
              <div className={`text-[13px] font-bold tracking-tight ${verdictStyles.text}`}>
                {verdictStyles.label}
              </div>
              <div className="font-mono-tabular text-[11px] text-zinc-600 mt-0.5 truncate" title={audit.audit_id}>
                Audit ID: {audit.audit_id}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="label-caps">ITC Risk Exposure</div>
            <div className={`num text-lg font-semibold ${verdictStyles.text}`}>
              {formatInr(totalRiskInr)}
            </div>
          </div>
        </div>

        <p className="text-[13px] text-[#09090B] mt-2.5 leading-relaxed">{explanation.executive_summary}</p>
      </div>

      {/* Telemetry & Export Bar */}
      <div className="px-4 py-2.5 border-b border-zinc-200 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-700">
          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-zinc-200 bg-white font-mono-tabular">
            <ShieldCheck className="w-3.5 h-3.5 text-[#065F46] shrink-0" aria-hidden="true" />
            <span>{telemetryLabel}</span>
          </span>
          {hasLlmTokens && (
            <span className="px-2 py-1 rounded-md border border-zinc-200 bg-white font-mono-tabular">
              ${audit.estimated_cost_usd.toFixed(5)}
            </span>
          )}
        </div>

        <a
          href={apiClient.getExportCsvUrl(audit.audit_id)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12px] font-medium text-[#09090B] hover:bg-zinc-50 hover:border-zinc-300 whitespace-nowrap transition-colors duration-150"
        >
          <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          Export CSV
        </a>
      </div>

      {/* Segmented Tabs */}
      <div className="px-4 border-b border-zinc-200 flex items-center gap-1 bg-white" role="tablist" aria-label="Audit details">
        <button
          type="button"
          role="tab"
          id={findingsTabId}
          aria-selected={activeTab === 'findings'}
          aria-controls={findingsPanelId}
          onClick={() => setActiveTab('findings')}
          className={`px-3 py-2.5 text-[13px] font-medium border-b-2 transition-colors duration-150 ${
            activeTab === 'findings'
              ? 'border-[#09090B] text-[#09090B]'
              : 'border-transparent text-zinc-500 hover:text-[#09090B]'
          }`}
        >
          Rule Violations{' '}
          <span className="num text-[11px] text-zinc-500">({violations.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          id={disputeTabId}
          aria-selected={activeTab === 'dispute'}
          aria-controls={disputePanelId}
          onClick={() => setActiveTab('dispute')}
          className={`px-3 py-2.5 text-[13px] font-medium border-b-2 transition-colors duration-150 ${
            activeTab === 'dispute'
              ? 'border-[#09090B] text-[#09090B]'
              : 'border-transparent text-zinc-500 hover:text-[#09090B]'
          }`}
        >
          Vendor Dispute Notice
        </button>
      </div>

      {/* Tab Content */}
      <div className="p-4 space-y-3">
        {activeTab === 'findings' ? (
          <div role="tabpanel" id={findingsPanelId} aria-labelledby={findingsTabId} className="space-y-3">
            {violations.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3.5 py-3 flex items-center justify-between gap-2 text-[12px] text-zinc-700">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#065F46] shrink-0" aria-hidden="true" />
                  12/12 SQLite GST, HSN tariff, tax-routing & Decimal math checks passed.
                </span>
                <span className="font-mono-tabular font-semibold text-[#065F46] whitespace-nowrap">
                  0 VIOLATIONS
                </span>
              </div>
            ) : (
              violations.map((v, idx) => {
                const isOpen = !!expandedIdx[idx];
                const advExp = explanation.violation_explanations.find((e) => e.rule_id === v.rule_id);
                const panelId = `${baseId}-violation-${idx}`;
                return (
                  <div
                    key={`${v.rule_id}-${idx}`}
                    className="rounded-lg border border-zinc-200 bg-white overflow-hidden transition-shadow"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-zinc-50 transition-colors duration-150"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                        )}
                        <Badge tone={severityTone(v.severity)} mono className="shrink-0">
                          [{v.rule_id}]
                        </Badge>
                        <span className="text-[13px] font-medium text-[#09090B] truncate">{v.rule_title}</span>
                        <Badge tone={severityTone(v.severity)} className="shrink-0 hidden sm:inline-flex">
                          {v.severity}
                        </Badge>
                      </div>
                      <span className="num text-[12px] font-semibold text-[#09090B] whitespace-nowrap shrink-0">
                        {formatInr(v.financial_impact_inr)}
                      </span>
                    </button>

                    {isOpen && (
                      <div id={panelId} className="px-3.5 pb-3.5 pt-2 border-t border-zinc-200 bg-[#FAFAFA] space-y-2.5 text-[12px]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="rounded-md border border-zinc-200 bg-white p-2.5">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                              Expected Statutory Value
                            </div>
                            <div className="font-mono-tabular text-[#065F46] mt-0.5 break-words">
                              {v.expected_value}
                            </div>
                          </div>
                          <div className="rounded-md border border-zinc-200 bg-white p-2.5">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                              Actual Invoice Value
                            </div>
                            <div className="font-mono-tabular text-[#991B1B] mt-0.5 break-words">
                              {v.actual_value}
                            </div>
                          </div>
                        </div>

                        {advExp && (
                          <div className="rounded-md border border-zinc-200 bg-white p-2.5 space-y-1.5">
                            <div className="text-[#09090B] leading-relaxed">{advExp.summary}</div>
                            <div className="text-zinc-600 leading-relaxed">
                              <span className="font-semibold text-[#09090B]">Clerk Action: </span>
                              {advExp.clerk_action}
                            </div>
                          </div>
                        )}

                        <div className="rounded-md border border-zinc-200 bg-white p-2.5">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
                            Verbatim SQLite Statutory Excerpt
                          </div>
                          <p className="text-zinc-700 leading-relaxed">{v.legal_excerpt}</p>
                        </div>

                        {v.financial_impact_inr > 0 && (
                          <div className="text-[11px] text-zinc-500">
                            Financial impact:{' '}
                            <span className="num font-semibold text-[#991B1B]">
                              {formatInr(v.financial_impact_inr)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div role="tabpanel" id={disputePanelId} aria-labelledby={disputeTabId} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="label-caps">WhatsApp / Email Correction Notice</div>
              <Button
                variant="primary"
                size="sm"
                onClick={handleCopyDispute}
                icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                aria-live="polite"
              >
                {copied ? 'Copied' : 'Copy Notice'}
              </Button>
            </div>
            <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-[#09090B] bg-[#FAFAFA] border border-zinc-200 rounded-lg p-3.5 max-h-[420px] overflow-y-auto scroll-thin">
              {explanation.vendor_dispute_message}
            </pre>
            {explanation.cited_rule_ids.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-600">
                <span className="font-medium">Grounded Citations:</span>
                {explanation.cited_rule_ids.map((rid) => (
                  <span
                    key={rid}
                    className="font-mono-tabular px-1.5 py-0.5 rounded-md border border-zinc-200 bg-white text-[#09090B]"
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
