import { useMemo, useState } from 'react';
import { Play, RefreshCw } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { EvalRunSummary } from '../types/audit';

interface BenchmarkViewProps {
  evalRun: EvalRunSummary | null;
  onRunEval: (mode: 'deterministic' | 'full') => void;
  running: boolean;
}

const CHART_COLORS = [
  '#10B981', // Clean - Emerald
  '#38BDF8', // Sky
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#A1A1AA', // Zinc 400
  '#22D3EE', // Cyan
  '#FB923C', // Orange
  '#71717A', // Zinc 500
];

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
      <div className="p-6 text-[13px] text-zinc-400">Loading 40-invoice benchmark metrics...</div>
    );
  }

  return (
    <div className="p-5 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-100">
            Evidence Benchmark — 40-Invoice Automated Evaluation
          </h2>
          <p className="text-[13px] text-zinc-400">
            Run ID <span className="font-mono-tabular text-zinc-200">{evalRun.run_id}</span> • Mode:{' '}
            <span className="font-mono-tabular text-zinc-200">{evalRun.mode}</span> • Precision{' '}
            <span className="font-mono-tabular">{evalRun.precision.toFixed(1)}%</span> / Recall{' '}
            <span className="font-mono-tabular">{evalRun.recall.toFixed(1)}%</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={() => onRunEval('deterministic')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 text-[13px] font-medium text-zinc-100 hover:border-zinc-700 hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
            Re-run Deterministic (40x)
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => onRunEval('full')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-500 text-white text-[12px] font-semibold shadow-card hover:bg-indigo-600 disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            Run Live Gemini Eval
          </button>
        </div>
      </div>

      {/* 4 Crisp KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Error Detection Accuracy
          </div>
          <div className="font-mono-tabular text-2xl font-semibold text-emerald-400 mt-1">
            {evalRun.error_detection_accuracy.toFixed(2)}%
          </div>
          <div className="text-[12px] text-zinc-400 mt-1">
            F1 Score: <span className="font-mono-tabular text-zinc-200">{evalRun.f1_score.toFixed(2)}%</span>
          </div>
        </div>

        <div className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Hallucination Rate
          </div>
          <div className="font-mono-tabular text-2xl font-semibold text-zinc-100 mt-1">
            {evalRun.hallucination_rate.toFixed(2)}%
          </div>
          <div className="text-[12px] text-zinc-400 mt-1">
            Citation Accuracy:{' '}
            <span className="font-mono-tabular text-zinc-200">
              {evalRun.exact_citation_accuracy.toFixed(2)}%
            </span>
          </div>
        </div>

        <div className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Avg Audit Latency
          </div>
          <div className="font-mono-tabular text-2xl font-semibold text-zinc-100 mt-1">
            {evalRun.avg_latency_ms.toFixed(2)} ms
          </div>
          <div className="text-[12px] text-zinc-400 mt-1">
            Across {evalRun.total_cases} synthetic invoices
          </div>
        </div>

        <div className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Est. Cost / Invoice
          </div>
          <div className="font-mono-tabular text-2xl font-semibold text-zinc-100 mt-1">
            ${evalRun.avg_cost_per_invoice_usd.toFixed(6)}
          </div>
          <div className="text-[12px] text-zinc-400 mt-1">
            Batch total:{' '}
            <span className="font-mono-tabular text-zinc-200">
              ${evalRun.total_cost_usd.toFixed(5)}
            </span>
          </div>
        </div>
      </div>

      {/* Category Distribution Donut with Custom Legend + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-3">
            Benchmark Category Mix
          </div>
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
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  >
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [`${value} cases`, name]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '6px',
                      border: '1px solid #E6E4F3',
                      color: '#2A2750',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#2A2750' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="sm:col-span-7 space-y-1.5">
              {chartData.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-zinc-200 truncate">{item.name}</span>
                  </div>
                  <div className="font-mono-tabular text-zinc-300 whitespace-nowrap shrink-0">
                    {item.value} <span className="text-zinc-500">({item.pct}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 transition-colors rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Trap Coverage Breakdown (Click to filter)
            </div>
            {filterCat !== 'ALL' && (
              <button
                type="button"
                onClick={() => setFilterCat('ALL')}
                className="text-[12px] text-zinc-300 hover:text-zinc-100 underline"
              >
                Show all {evalRun.total_cases}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {evalRun.category_breakdown.map((cat) => {
              const selected = filterCat === cat.category;
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() =>
                    setFilterCat((prev) => (prev === cat.category ? 'ALL' : cat.category))
                  }
                  className={`text-left rounded-md border p-3 transition-colors duration-150 ${
                    selected
                      ? 'border-sky-500/50 bg-sky-500/10'
                      : 'border-zinc-800 bg-zinc-950/80 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-[12px] font-medium text-zinc-100 truncate">
                    {cat.category}
                  </div>
                  <div className="font-mono-tabular text-base font-semibold text-emerald-400 mt-1">
                    {cat.passed}/{cat.total}
                  </div>
                  <div className="text-[11px] text-zinc-500">Passed</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 40-Case Interactive Results Table */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-zinc-800 bg-zinc-950/70 flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Individual Case Ledger ({filteredResults.length} cases)
          </span>
        </div>
        <div className="overflow-x-auto max-h-[440px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-zinc-950 border-b border-zinc-800">
              <tr>
                <th className="py-2 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Case
                </th>
                <th className="py-2 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Category
                </th>
                <th className="py-2 px-3 min-w-[240px] text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Scenario Description
                </th>
                <th className="py-2 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Expected Rules
                </th>
                <th className="py-2 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Cited Rules
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Latency
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 text-[12px]">
              {filteredResults.map((row) => (
                <tr key={row.case_id} className="hover:bg-zinc-800/40">
                  <td className="py-2 px-3 font-mono-tabular font-medium text-zinc-100 whitespace-nowrap">
                    {row.case_id}
                  </td>
                  <td className="py-2 px-3 text-zinc-300 whitespace-nowrap">{row.category}</td>
                  <td className="py-2 px-3 text-zinc-200 min-w-[240px]">{row.description}</td>
                  <td className="py-2 px-3 font-mono-tabular text-zinc-400 whitespace-nowrap">
                    {row.expected_rule_ids.length > 0 ? row.expected_rule_ids.join(', ') : 'CLEAN'}
                  </td>
                  <td className="py-2 px-3 font-mono-tabular text-zinc-100 whitespace-nowrap">
                    {row.cited_rule_ids.length > 0 ? row.cited_rule_ids.join(', ') : 'CLEAN'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono-tabular text-zinc-400 whitespace-nowrap">
                    {row.latency_ms.toFixed(2)} ms
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-block font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border ${
                        row.passed
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                      }`}
                    >
                      {row.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
