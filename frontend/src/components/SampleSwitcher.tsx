import { useRef, useState } from 'react';
import { ChevronDown, Download, FileUp, Loader2, Menu, UploadCloud } from 'lucide-react';
import { apiClient } from '../api/client';
import type { SampleScenario } from '../types/audit';

interface SampleSwitcherProps {
  title: string;
  invoiceLabel?: string;
  samples: SampleScenario[];
  selectedSampleId: string;
  onSelectSample: (sampleId: string) => void;
  onRunSample: (sampleId: string) => void;
  onUploadFile: (file: File) => void;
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
  onUploadFile,
  onOpenMobileSidebar,
  loading,
}: SampleSwitcherProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectedSample = samples.find((s) => s.sample_id === selectedSampleId) || samples[0];

  const handleFileChange = (files: FileList | null) => {
    if (files && files[0]) {
      onUploadFile(files[0]);
    }
  };

  return (
    <header
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        // Only clear when leaving the header element itself
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFileChange(e.dataTransfer.files);
      }}
      className={`h-14 shrink-0 bg-white border-b border-zinc-200 px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-3 transition-colors duration-150 sticky top-0 z-30 ${
        isDragging ? 'bg-zinc-50 ring-2 ring-inset ring-[#09090B]' : ''
      }`}
      aria-label="Audit toolbar"
    >
      {/* Drag-and-drop hint overlay */}
      {isDragging && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-white/80 backdrop-blur-[1px]"
          aria-hidden="true"
        >
          <div className="inline-flex items-center gap-2 rounded-lg border-2 border-dashed border-[#09090B] bg-white px-4 py-2 text-[13px] font-medium text-[#09090B] shadow-card">
            <UploadCloud className="w-4 h-4" />
            Drop PDF, image, or JSON to audit
          </div>
        </div>
      )}

      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-1.5 rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-50 transition-colors"
          aria-label="Open navigation"
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <h1 className="text-[14px] sm:text-[15px] font-semibold text-[#09090B] truncate leading-tight">
            {title}
          </h1>
          {invoiceLabel && (
            <div className="hidden sm:flex items-center gap-1.5 mt-0.5 min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 shrink-0">Invoice</span>
              <span className="font-mono-tabular text-[11px] text-zinc-600 truncate max-w-[300px]">
                {invoiceLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {loading && (
          <span
            className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-zinc-500 font-mono-tabular"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            Auditing…
          </span>
        )}

        <div className="relative">
          <label htmlFor="sample-select" className="sr-only">
            Select sample invoice
          </label>
          <select
            id="sample-select"
            value={selectedSampleId}
            onChange={(e) => {
              const id = e.target.value;
              onSelectSample(id);
              onRunSample(id);
            }}
            disabled={samples.length === 0 || loading}
            className="appearance-none bg-white border border-zinc-200 hover:border-zinc-300 rounded-md pl-2.5 pr-7 py-1.5 text-[12px] font-medium text-[#09090B] focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent transition-colors duration-150 max-w-[180px] sm:max-w-[240px] truncate disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {samples.length === 0 && <option value="">Loading samples…</option>}
            {samples.map((s) => (
              <option key={s.sample_id} value={s.sample_id}>
                {s.category} — {s.title}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-zinc-500 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" aria-hidden="true" />
        </div>

        {selectedSample && (
          <a
            href={apiClient.getSamplePdfUrl(selectedSample.pdf_url)}
            target="_blank"
            rel="noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-[#09090B] hover:border-zinc-300 whitespace-nowrap transition-colors duration-150"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            Sample PDF
          </a>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.json"
          className="hidden"
          aria-label="Upload invoice file"
          onChange={(e) => {
            handleFileChange(e.target.files);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          aria-busy={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#09090B] text-white text-[12px] font-medium hover:bg-[#27272A] active:bg-[#18181B] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap transition-colors duration-150"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <FileUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          {loading ? 'Auditing…' : 'Upload PDF'}
        </button>
      </div>
    </header>
  );
}
