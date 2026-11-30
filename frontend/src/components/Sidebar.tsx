import {
  BookOpen,
  CheckCircle2,
  Cpu,
  FileCheck2,
  History,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { HealthResponse } from '../types/audit';

export type NavTab = 'workspace' | 'history' | 'rulebook' | 'evidence' | 'stack';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  health: HealthResponse | null;
  apiOnline: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof FileCheck2 }[] = [
  { id: 'workspace', label: 'Audit Workstation', icon: FileCheck2 },
  { id: 'history', label: 'Audit History', icon: History },
  { id: 'rulebook', label: 'Rulebook Explorer', icon: BookOpen },
  { id: 'evidence', label: 'Evidence Benchmark', icon: CheckCircle2 },
  { id: 'stack', label: 'Tech Stack', icon: Cpu },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  health,
  apiOnline,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const railContent = (
    <div className="w-[220px] h-full bg-white/70 backdrop-blur-md border-r border-zinc-800 flex flex-col justify-between">
      <div>
        <div className="h-14 px-4 border-b border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-zinc-100 leading-none">
                LedgerGuard
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5 truncate">GST Compliance Desk</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pt-4 pb-2">
          <div className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Workstation
          </div>
          <nav className="space-y-0.5">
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
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-100 shadow-card'
                      : 'text-zinc-400 hover:bg-indigo-50/60 hover:text-zinc-100 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-400' : ''}`}
                    strokeWidth={1.75}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-3 border-t border-zinc-800">
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Engine Status
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
              <span
                className={`w-2 h-2 rounded-full ${apiOnline ? 'bg-emerald-400' : 'bg-rose-400'}`}
              />
              {apiOnline ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="mt-2 space-y-1 text-[11px] text-zinc-400">
            <div className="flex justify-between gap-2">
              <span>Primary</span>
              <span className="font-mono-tabular text-zinc-200 truncate">
                {health?.primary_model || 'gemini-4-hydrogen'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>SQLite</span>
              <span className="font-mono-tabular text-zinc-200 whitespace-nowrap">
                {health ? `${health.rules_count} rules / ${health.hsn_count} HSN` : '12 / 35'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[220px] shrink-0 h-screen sticky top-0">
        {railContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-indigo-950/30 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{railContent}</div>
        </div>
      )}
    </>
  );
}
