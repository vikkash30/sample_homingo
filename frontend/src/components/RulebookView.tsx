import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { GstRule, HsnRecord } from '../types/audit';
import { Badge, severityTone } from './ui/Badge';
import { EmptyState } from './ui/EmptyState';

interface RulebookViewProps {
  rules: GstRule[];
  hsnMaster: HsnRecord[];
}

const TH = 'py-2.5 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500 whitespace-nowrap';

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
        r.condition_summary.toLowerCase().includes(q) ||
        r.legal_excerpt.toLowerCase().includes(q) ||
        r.source_section.toLowerCase().includes(q),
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

  const resultCount = subTab === 'rules' ? filteredRules.length : filteredHsn.length;
  const totalCount = subTab === 'rules' ? rules.length : hsnMaster.length;

  return (
    <div className="p-4 sm:p-5 space-y-4 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#09090B]">
            Deterministic SQLite Rulebook &amp; HSN Schedule
          </h2>
          <p className="text-[13px] text-zinc-500 mt-0.5 max-w-2xl">
            Authoritative GST compliance rules (`gst_rules`) and tariff slabs (`hsn_master`) queried
            in pure Python.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-1 shadow-card" role="tablist" aria-label="Rulebook sections">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'rules'}
            onClick={() => setSubTab('rules')}
            className={`px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ${
              subTab === 'rules' ? 'bg-[#09090B] text-white' : 'text-zinc-600 hover:text-[#09090B] hover:bg-zinc-50'
            }`}
          >
            GST Rules <span className={subTab === 'rules' ? 'text-white/70' : 'text-zinc-500'}>({rules.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'hsn'}
            onClick={() => setSubTab('hsn')}
            className={`px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ${
              subTab === 'hsn' ? 'bg-[#09090B] text-white' : 'text-zinc-600 hover:text-[#09090B] hover:bg-zinc-50'
            }`}
          >
            HSN Master <span className={subTab === 'hsn' ? 'text-white/70' : 'text-zinc-500'}>({hsnMaster.length})</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3" role="search">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <label htmlFor="rulebook-search" className="sr-only">
            Search {subTab === 'rules' ? 'rules' : 'HSN master'}
          </label>
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            id="rulebook-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              subTab === 'rules'
                ? 'Search by rule ID (GST-R04), title, or statutory section...'
                : 'Search HSN code (481910), item description, or category...'
            }
            className="w-full pl-9 pr-9 py-2 rounded-md border border-zinc-200 bg-white text-[13px] text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-[#09090B] hover:bg-zinc-100 transition-colors"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {subTab === 'hsn' && (
          <>
            <label htmlFor="hsn-rate-filter" className="sr-only">
              Filter by GST slab
            </label>
            <select
              id="hsn-rate-filter"
              value={rateFilter}
              onChange={(e) => setRateFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-zinc-200 bg-white text-[13px] text-[#09090B] focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent transition-colors"
            >
              <option value="ALL">All GST Slabs</option>
              <option value="0">0% Exempt</option>
              <option value="5">5% Slab</option>
              <option value="12">12% Slab</option>
              <option value="18">18% Slab</option>
              <option value="28">28% Slab</option>
            </select>
          </>
        )}

        <span className="text-[12px] text-zinc-500 num whitespace-nowrap ml-auto" aria-live="polite">
          {resultCount} of {totalCount}
        </span>
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl shadow-card overflow-hidden">
        <div className="overflow-x-auto scroll-thin">
          {subTab === 'rules' ? (
            <table className="w-full text-left border-collapse">
              <caption className="sr-only">GST compliance rules</caption>
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-zinc-200 bg-[#FAFAFA]">
                  <th scope="col" className={TH}>Rule ID</th>
                  <th scope="col" className={TH}>Severity</th>
                  <th scope="col" className={`${TH} min-w-[280px]`}>Title &amp; Condition</th>
                  <th scope="col" className={TH}>Statutory Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-[13px]">
                {filteredRules.map((r) => (
                  <tr key={r.rule_id} className="hover:bg-zinc-50 transition-colors duration-150 align-top">
                    <td className="py-3 px-3 font-mono-tabular font-semibold text-[#09090B] whitespace-nowrap">
                      {r.rule_id}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge tone={severityTone(r.severity)} mono>
                        {r.severity}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 space-y-1 min-w-[280px]">
                      <div className="font-medium text-[#09090B]">{r.rule_title}</div>
                      <div className="text-[12px] text-zinc-600 leading-relaxed">{r.condition_summary}</div>
                      <div className="text-[11px] text-zinc-500 leading-relaxed">{r.legal_excerpt}</div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">{r.category}</div>
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-[12px] text-zinc-600 whitespace-nowrap">
                      {r.source_section}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <caption className="sr-only">HSN / SAC tariff schedule</caption>
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-zinc-200 bg-[#FAFAFA]">
                  <th scope="col" className={TH}>HSN / SAC</th>
                  <th scope="col" className={TH}>Category</th>
                  <th scope="col" className={`${TH} min-w-[240px]`}>Description</th>
                  <th scope="col" className={`${TH} text-right`}>GST %</th>
                  <th scope="col" className={`${TH} text-right`}>CGST / SGST</th>
                  <th scope="col" className={TH}>ITC Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-[13px]">
                {filteredHsn.map((h) => (
                  <tr key={h.hsn_code} className="hover:bg-zinc-50 transition-colors duration-150 align-top">
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#09090B] whitespace-nowrap">
                      {h.hsn_code}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 whitespace-nowrap">{h.category}</td>
                    <td className="py-2.5 px-3 text-[#09090B] min-w-[240px]">
                      <div className="leading-relaxed">{h.description}</div>
                      {h.itc_notes && <div className="text-[11px] text-zinc-500 leading-relaxed">{h.itc_notes}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#09090B] whitespace-nowrap">
                      {h.gst_rate}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-zinc-600 whitespace-nowrap">
                      {h.cgst_rate}% / {h.sgst_rate}%
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <Badge tone={h.itc_eligible ? 'success' : 'danger'}>
                        {h.itc_eligible ? 'Eligible' : 'Blocked Sec 17(5)'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {resultCount === 0 && (
          <EmptyState
            icon={<Search className="w-8 h-8" strokeWidth={1.5} />}
            title="No matches"
            description={
              subTab === 'rules'
                ? `No GST rules match "${query}". Try a different keyword.`
                : `No HSN entries match your filters. Clear search or reset the GST slab filter.`
            }
          />
        )}
      </div>
    </div>
  );
}
