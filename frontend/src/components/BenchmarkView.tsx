import { useMemo, useState, type ReactNode } from 'react';
import { Play, RefreshCw } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { EvalRunSummary } from '../types/audit';
import { Badge } from './ui/Badge';
import { EmptyState } from './ui/EmptyState';

interface BenchmarkViewProps {
  evalRun: EvalRunSummary | null;
  onRunEval: (mode: 'deterministic' | 'full') => void;
  running: boolean;
}

const CHART_COLORS = [
  '#09090B',
  '#065F46',
  '#B45309',
  '#991B1B',
  '#3F3F46',
  '#52525B',
  '#71717A',
  '#A1A1AA',
];

const TH = 'py-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap';

function KpiCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: ReactNode;
  accent?: string;
}) {
  return (
    <div className="bg-white border border-zinc-200 rounded-xl shadow-card p-4 hover:shadow-card-hover transition-shadow">
      <div className="label-caps">{label}</div>
      <div className={`num text-2xl font-semibold mt-1.5 ${accent ?? 'text-[#09090B]'}`}>{value}</div>
      <div className="text-[12px] text-zinc-500 mt-1">{sub}</div>
    </div>
  );
}

export function BenchmarkView({ evalRun, onRunEval, running }: BenchmarkViewProps) {
  const [filterCat, setFilterCat] = useState<string>('ALL');

  const chartData = useMemo(() => {
    if (!evalRun) return [];
    const total = evalRun.total_cases || 1;
    return evalRun.category_breakdown.map((c, idx) => ({
      name: c.category,
      value: c.total,
      passed: c.passed,
      pct: ((c.total / total) * 100).toFixed(1),
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));
  }, [evalRun]);

  const filteredResults = useMemo(() => {
    if (!evalRun) return [];
    return evalRun.results.filter((r) => filterCat === 'ALL' || r.category === filterCat);
  }, [evalRun, filterCat]);

  if (!evalRun) {
    return (
      <div className="p-5">
        <EmptyState title="Loading 40-invoice benchmark metrics…" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-5 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#09090B]">
            Evidence Benchmark — 40-Invoice Automated Evaluation
          </h2>
          <p className="text-[13px] text-zinc-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span>Run ID <span className="font-mono-tabular text-[#09090B]">{evalRun.run_id}</span></span>
            <span className="text-zinc-400">•</span>
            <span>Mode: <span className="font-mono-tabular text-[#09090B]">{evalRun.mode}</span></span>
            <span className="text-zinc-400">•</span>
            <span>Precision <span className="font-mono-tabular">{evalRun.precision.toFixed(1)}%</span></span>
            <span className="text-zinc-400">/</span>
            <span>Recall <span className="font-mono-tabular">{evalRun.recall.toFixed(1)}%</span></span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={running}
            onClick={() => onRunEval('deterministic')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[13px] font-medium text-[#09090B] hover:bg-zinc-50 hover:border-zinc-300 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
            Re-run Deterministic (40x)
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => onRunEval('full')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#09090B] text-white text-[13px] font-medium hover:bg-[#27272A] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Run Live Gemini Eval
          </button>
        </div>
      </div>

      {/* 4 Crisp KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Error Detection Accuracy"
          value={`${evalRun.error_detection_accuracy.toFixed(2)}%`}
          accent="text-[#065F46]"
          sub={
            <>
              F1 Score: <span className="font-mono-tabular">{evalRun.f1_score.toFixed(2)}%</span>
            </>
          }
        />
        <KpiCard
          label="Hallucination Rate"
          value={`${evalRun.hallucination_rate.toFixed(2)}%`}
          accent={evalRun.hallucination_rate > 0 ? 'text-[#991B1B]' : 'text-[#09090B]'}
          sub={
            <>
              Citation Accuracy:{' '}
              <span className="font-mono-tabular">{evalRun.exact_citation_accuracy.toFixed(2)}%</span>
            </>
          }
        />
        <KpiCard
          label="Avg Audit Latency"
          value={`${evalRun.avg_latency_ms.toFixed(2)} ms`}
          sub={<>Across {evalRun.total_cases} synthetic invoices</>}
        />
        <KpiCard
          label="Est. Cost / Invoice"
          value={`$${evalRun.avg_cost_per_invoice_usd.toFixed(6)}`}
          sub={
            <>
              Batch total:{' '}
              <span className="font-mono-tabular">${evalRun.total_cost_usd.toFixed(5)}</span>
            </>
          }
        />
      </div>

      {/* Category Distribution Donut with Custom Legend + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl shadow-card p-4">
          <div className="label-caps mb-3">Benchmark Category Mix</div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-5 h-[190px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={72}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [`${value} cases`, name]}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E4E4E7',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px -2px rgb(0 0 0 / 0.1)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="sm:col-span-7 space-y-1.5">
              {chartData.map((item) => (
                <div key={item.name} className="flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="text-[#09090B] truncate">{item.name}</span>
                  </div>
                  <div className="font-mono-tabular text-zinc-600 whitespace-nowrap shrink-0">
                    {item.value} <span className="text-zinc-500">({item.pct}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="label-caps">Trap Coverage Breakdown (Click to filter)</div>
            {filterCat !== 'ALL' && (
              <button
                type="button"
                onClick={() => setFilterCat('ALL')}
                className="text-[12px] text-zinc-600 hover:text-[#09090B] underline"
              >
                Show all {evalRun.total_cases}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {evalRun.category_breakdown.map((cat) => {
              const selected = filterCat === cat.category;
              const passRate = cat.total ? Math.round((cat.passed / cat.total) * 100) : 0;
              return (
                <button
                  key={cat.category}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilterCat((prev) => (prev === cat.category ? 'ALL' : cat.category))}
                  className={`text-left rounded-lg border p-3 transition-all duration-150 ${
                    selected
                      ? 'border-[#09090B] bg-zinc-100 shadow-card'
                      : 'border-zinc-200 bg-[#FAFAFA] hover:border-zinc-300 hover:bg-white'
                  }`}
                >
                  <div className="text-[12px] font-medium text-[#09090B] truncate">{cat.category}</div>
                  <div className="num text-base font-semibold text-[#065F46] mt-1">
                    {cat.passed}/{cat.total}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-zinc-500">Passed</span>
                    <span className="text-[11px] text-zinc-500 num">{passRate}%</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 40-Case Interactive Results Table (Single-container scroll) */}
      <div className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-zinc-200 bg-[#FAFAFA] flex items-center justify-between">
          <span className="label-caps">Individual Case Ledger ({filteredResults.length} cases)</span>
          {filterCat !== 'ALL' && <Badge tone="neutral">{filterCat}</Badge>}
        </div>
        <div className="overflow-x-auto max-h-[440px] scroll-thin">
          <table className="w-full text-left border-collapse">
            <caption className="sr-only">Benchmark case results</caption>
            <thead className="sticky top-0 z-10 bg-[#FAFAFA] border-b border-zinc-200">
              <tr>
                <th scope="col" className={TH}>Case</th>
                <th scope="col" className={TH}>Category</th>
                <th scope="col" className={`${TH} min-w-[240px]`}>Scenario Description</th>
                <th scope="col" className={TH}>Expected Rules</th>
                <th scope="col" className={TH}>Cited Rules</th>
                <th scope="col" className={`${TH} text-right`}>Latency</th>
                <th scope="col" className={`${TH} text-right`}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-[12px]">
              {filteredResults.map((row) => (
                <tr key={row.case_id} className="hover:bg-zinc-50 transition-colors duration-150">
                  <td className="py-2 px-3 font-mono-tabular font-medium text-[#09090B] whitespace-nowrap">
                    {row.case_id}
                  </td>
                  <td className="py-2 px-3 text-zinc-700 whitespace-nowrap">{row.category}</td>
                  <td className="py-2 px-3 text-[#09090B] min-w-[240px] leading-relaxed">{row.description}</td>
                  <td className="py-2 px-3 font-mono-tabular text-zinc-600 whitespace-nowrap">
                    {row.expected_rule_ids.length > 0 ? row.expected_rule_ids.join(', ') : 'CLEAN'}
                  </td>
                  <td className="py-2 px-3 font-mono-tabular text-[#09090B] whitespace-nowrap">
                    {row.cited_rule_ids.length > 0 ? row.cited_rule_ids.join(', ') : 'CLEAN'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono-tabular text-zinc-600 whitespace-nowrap">
                    {row.latency_ms.toFixed(2)} ms
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <Badge tone={row.passed ? 'success' : 'danger'} mono>
                      {row.passed ? 'PASS' : 'FAIL'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredResults.length === 0 && (
            <EmptyState title="No cases in this category" description="Clear the filter to see all cases." />
          )}
        </div>
      </div>
    </div>
  );
}
