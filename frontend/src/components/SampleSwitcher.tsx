import { ChevronDown, Download, FileUp, Menu } from 'lucide-react';
import { apiClient } from '../api/client';
import type { SampleScenario } from '../types/audit';

interface SampleSwitcherProps {
  title: string;
  invoiceLabel?: string;
  samples: SampleScenario[];
  selectedSampleId: string;
  onSelectSample: (sampleId: string) => void;
  onRunSample: (sampleId: string) => void;
  onOpenUploadModal: () => void;
  onOpenMobileSidebar: () => void;
  loading: boolean;
}

export function SampleSwitcher({
  title,
  invoiceLabel,
  samples,
  selectedSampleId,
  onSelectSample,
  onRunSample,
  onOpenUploadModal,
  onOpenMobileSidebar,
  loading,
}: SampleSwitcherProps) {
  const selectedSample = samples.find((s) => s.sample_id === selectedSampleId) || samples[0];

  return (
    <header className="h-14 shrink-0 bg-white/70 backdrop-blur-md border-b border-zinc-800 px-4 lg:px-5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-1.5 rounded-lg border border-zinc-800 text-zinc-300 hover:bg-zinc-800"
          aria-label="Open navigation"
        >
          <Menu className="w-4 h-4" />
        </button>
        <h1 className="text-[14px] font-semibold text-zinc-100 truncate">{title}</h1>
        {invoiceLabel && (
          <span className="hidden sm:inline-block font-mono-tabular text-[11px] px-2 py-0.5 rounded border border-zinc-800 bg-zinc-950 text-zinc-300 truncate max-w-[260px]">
            {invoiceLabel}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="relative">
          <select
            aria-label="Select sample invoice"
            value={selectedSampleId}
            onChange={(e) => {
              const id = e.target.value;
              onSelectSample(id);
              onRunSample(id);
            }}
            disabled={samples.length === 0}
            className="appearance-none bg-zinc-950 border border-zinc-800 hover:border-zinc-700 rounded-lg pl-2.5 pr-7 py-1.5 text-[12px] font-medium text-zinc-100 focus:outline-none focus:ring-1 focus:ring-sky-500 transition-colors duration-150 max-w-[200px] sm:max-w-[260px] truncate"
          >
            {samples.map((s) => (
              <option key={s.sample_id} value={s.sample_id} className="bg-zinc-950 text-zinc-100">
                {s.category} — {s.title}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-zinc-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
        </div>

        {selectedSample && (
          <a
            href={apiClient.getSamplePdfUrl(selectedSample.pdf_url)}
            target="_blank"
            rel="noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950 text-[12px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100 whitespace-nowrap transition-colors duration-150"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            Sample PDF
          </a>
        )}

        <button
          type="button"
          onClick={onOpenUploadModal}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 text-white text-[12px] font-semibold shadow-card hover:bg-indigo-600 disabled:opacity-60 whitespace-nowrap transition-colors duration-150"
        >
          <FileUp className="w-3.5 h-3.5" strokeWidth={2} />
          {loading ? 'Auditing...' : 'Upload PDF'}
        </button>
      </div>
    </header>
  );
}
