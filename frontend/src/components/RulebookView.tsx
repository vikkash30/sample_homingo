import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { GstRule, HsnRecord } from '../types/audit';

interface RulebookViewProps {
  rules: GstRule[];
  hsnMaster: HsnRecord[];
}

export function RulebookView({ rules, hsnMaster }: RulebookViewProps) {
  const [subTab, setSubTab] = useState<'rules' | 'hsn'>('rules');
  const [query, setQuery] = useState('');
  const [rateFilter, setRateFilter] = useState<string>('ALL');

  const filteredRules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rules.filter(
      (r) =>
        !q ||
        r.rule_id.toLowerCase().includes(q) ||
        r.rule_title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.legal_excerpt.toLowerCase().includes(q),
    );
  }, [rules, query]);

  const filteredHsn = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hsnMaster.filter((h) => {
      const matchQuery =
        !q ||
        h.hsn_code.toLowerCase().includes(q) ||
        h.description.toLowerCase().includes(q) ||
        h.category.toLowerCase().includes(q);
      const matchRate = rateFilter === 'ALL' || String(h.gst_rate) === rateFilter;
      return matchQuery && matchRate;
    });
  }, [hsnMaster, query, rateFilter]);

  return (
    <div className="p-5 space-y-4 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-100">
            Deterministic SQLite Rulebook & HSN Schedule
          </h2>
          <p className="text-[13px] text-zinc-400">
            Authoritative GST compliance rules (gst_rules) and tariff slabs (hsn_master) queried in
            pure Python.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`px-3 py-1 rounded text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ${
              subTab === 'rules'
                ? 'bg-indigo-500 text-white'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            GST Rules ({rules.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('hsn')}
            className={`px-3 py-1 rounded text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ${
              subTab === 'hsn' ? 'bg-indigo-500 text-white' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            HSN Master ({hsnMaster.length})
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              subTab === 'rules'
                ? 'Search by rule ID (GST-R04), title, or statutory section...'
                : 'Search HSN code (481910), item description, or category...'
            }
            className="w-full pl-9 pr-3 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>

        {subTab === 'hsn' && (
          <select
            aria-label="Filter by GST slab"
            value={rateFilter}
            onChange={(e) => setRateFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 text-[13px] text-zinc-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="ALL">All GST Slabs</option>
            <option value="0">0% Exempt</option>
            <option value="5">5% Slab</option>
            <option value="12">12% Slab</option>
            <option value="18">18% Slab</option>
            <option value="28">28% Slab</option>
          </select>
        )}
      </div>

      <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          {subTab === 'rules' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/70">
                  <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Rule ID
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Severity
                  </th>
                  <th className="py-2.5 px-3 min-w-[280px] text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Title & Condition
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Statutory Source
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 text-[13px]">
                {filteredRules.map((r) => (
                  <tr key={r.rule_id} className="hover:bg-zinc-800/40 transition-colors duration-150">
                    <td className="py-3 px-3 align-top font-mono-tabular font-semibold text-zinc-100 whitespace-nowrap">
                      {r.rule_id}
                    </td>
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      <span
                        className={`font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          r.severity === 'CRITICAL'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {r.severity}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-top space-y-1 min-w-[280px]">
                      <div className="font-medium text-zinc-100">{r.rule_title}</div>
                      <div className="text-[12px] text-zinc-300">{r.condition_summary}</div>
                      <div className="text-[11px] text-zinc-400">{r.legal_excerpt}</div>
                    </td>
                    <td className="py-3 px-3 align-top font-mono-tabular text-[12px] text-zinc-400 whitespace-nowrap">
                      {r.source_section}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/70">
                  <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    HSN / SAC
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Category
                  </th>
                  <th className="py-2.5 px-3 min-w-[240px] text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Description
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    GST %
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    CGST / SGST
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    ITC Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 text-[13px]">
                {filteredHsn.map((h) => (
                  <tr
                    key={h.hsn_code}
                    className="hover:bg-zinc-800/40 transition-colors duration-150"
                  >
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold text-zinc-100 whitespace-nowrap">
                      {h.hsn_code}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-300 whitespace-nowrap">{h.category}</td>
                    <td className="py-2.5 px-3 text-zinc-100 min-w-[240px]">
                      <div>{h.description}</div>
                      {h.itc_notes && (
                        <div className="text-[11px] text-zinc-400">{h.itc_notes}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-zinc-100 whitespace-nowrap">
                      {h.gst_rate}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-zinc-400 whitespace-nowrap">
                      {h.cgst_rate}% / {h.sgst_rate}%
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                          h.itc_eligible
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {h.itc_eligible ? 'Eligible' : 'Blocked Sec 17(5)'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
