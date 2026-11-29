import { useEffect } from 'react';
import { BookOpen, CheckCircle2, FileCheck2, History, ShieldCheck, X } from 'lucide-react';
import type { HealthResponse } from '../types/audit';

export type NavTab = 'workspace' | 'history' | 'rulebook' | 'evidence';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  health: HealthResponse | null;
  apiOnline: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof FileCheck2; hint: string }[] = [
  { id: 'workspace', label: 'Audit Workstation', icon: FileCheck2, hint: 'Run & inspect audits' },
  { id: 'history', label: 'Audit History', icon: History, hint: 'Persisted runs' },
  { id: 'rulebook', label: 'Rulebook Explorer', icon: BookOpen, hint: 'GST rules & HSN' },
  { id: 'evidence', label: 'Evidence Benchmark', icon: CheckCircle2, hint: '40-invoice eval' },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  health,
  apiOnline,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  // Close mobile drawer on Escape + lock body scroll while open
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen, onCloseMobile]);

  const railContent = (
    <div className="w-[232px] h-full bg-white border-r border-zinc-200 flex flex-col justify-between">
      <div className="min-h-0">
        <div className="h-14 px-4 border-b border-zinc-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#09090B] text-white flex items-center justify-center shrink-0 shadow-card">
              <ShieldCheck className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-[#09090B] leading-none">
                LedgerGuard
              </div>
              <div className="text-[11px] text-zinc-500 mt-1 truncate">GST Compliance Desk</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md text-zinc-500 hover:text-[#09090B] hover:bg-zinc-100 transition-colors"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-3 pt-4 pb-3">
          <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Workstation
          </div>
          <nav className="space-y-1" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 border ${
                    isActive
                      ? 'bg-zinc-100 text-[#09090B] border-zinc-200 shadow-card'
                      : 'text-zinc-600 hover:bg-zinc-50 hover:text-[#09090B] border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#09090B]' : 'text-zinc-400 group-hover:text-zinc-600'}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#09090B] shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-3 border-t border-zinc-200 shrink-0">
        <div className="rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Engine Status
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-700">
              <span className="relative flex h-2 w-2">
                {apiOnline && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${apiOnline ? 'bg-emerald-600' : 'bg-red-600'}`}
                />
              </span>
              {apiOnline ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="mt-2.5 space-y-1.5 text-[11px] text-zinc-600">
            <div className="flex justify-between gap-2">
              <span>Primary</span>
              <span className="font-mono-tabular text-[#09090B] truncate" title={health?.primary_model}>
                {health?.primary_model || 'gemini-4-hydrogen'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Rules</span>
              <span className="font-mono-tabular text-[#09090B] whitespace-nowrap">
                {health ? `${health.rules_count} GST / ${health.hsn_count} HSN` : '12 / 35'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Audits</span>
              <span className="font-mono-tabular text-[#09090B] whitespace-nowrap">
                {health ? health.audits_count : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[232px] shrink-0 h-screen sticky top-0">
        {railContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation">
          <div
            className="fixed inset-0 bg-zinc-950/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full shadow-raised">{railContent}</div>
        </div>
      )}
    </>
  );
}
