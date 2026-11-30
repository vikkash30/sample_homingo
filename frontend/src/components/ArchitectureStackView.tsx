import { useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Database,
  FileText,
  Layers,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { HealthResponse } from '../types/audit';
import { ThreeComplianceOrb } from './ThreeComplianceOrb';

interface ArchitectureStackViewProps {
  health: HealthResponse | null;
  apiOnline: boolean;
}

interface StackLayer {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  badges: string[];
  icon: typeof Layers;
  exactRole: string;
  filesUsed: string[];
  whyWeChoseIt: string;
}

const STACK_LAYERS: StackLayer[] = [
  {
    id: 'frontend',
    step: '01',
    title: 'Frontend UI',
    subtitle: 'Interactive Dark Workstation',
    badges: ['React 18', 'TypeScript', 'Tailwind CSS', 'Three.js', 'Recharts'],
    icon: Layers,
    exactRole:
      'Renders the split-pane Invoice Ledger, cross-pane violation inspector, WebGL 3D state visualizer, searchable SQLite rulebook, and 40-invoice Evidence dashboard.',
    filesUsed: [
      'frontend/src/App.tsx',
      'frontend/src/components/ThreeComplianceOrb.tsx',
      'frontend/src/components/InvoiceLedgerPane.tsx',
      'frontend/src/components/AuditInspectorPane.tsx',
    ],
    whyWeChoseIt:
      'Strict TypeScript + Tailwind utility tokens enforce dense fintech ergonomics, while vanilla Three.js keeps WebGL overhead light with zero React reconciler conflicts.',
  },
  {
    id: 'api',
    step: '02',
    title: 'API & Schema Layer',
    subtitle: 'Typed Contract & Validation',
    badges: ['FastAPI', 'Uvicorn', 'Pydantic v2'],
    icon: Server,
    exactRole:
      'Exposes REST endpoints for sample runs, multipart PDF/image/JSON uploads, audit history persistence, CSV accounting exports, and automated benchmark runs.',
    filesUsed: ['backend/main.py', 'backend/schemas.py'],
    whyWeChoseIt:
      'Pydantic v2 enforces strict structured schemas and serializes exact Python Decimal values to JSON without sacrificing validation speed.',
  },
  {
    id: 'doc',
    step: '03',
    title: 'Document Engine',
    subtitle: 'PDF Text & Scan Fallback',
    badges: ['PyMuPDF (fitz)', 'fpdf2'],
    icon: FileText,
    exactRole:
      'Extracts native text from uploaded GST PDFs and automatically renders 150-DPI PNG pages for multimodal scanning when documents are image-only; fpdf2 generates realistic B2B test invoices.',
    filesUsed: ['backend/extractor.py', 'backend/seed_data.py'],
    whyWeChoseIt:
      'PyMuPDF runs in milliseconds without heavy external OCR binaries, giving clean text first and seamless image fallback for scanned bills.',
  },
  {
    id: 'core',
    step: '04',
    title: 'Deterministic Core',
    subtitle: 'Zero-LLM Arithmetic & Rules',
    badges: ['Python Decimal', 'SQLite', '35 HSN', '12 Rules'],
    icon: Database,
    exactRole:
      'Executes all GSTIN mod-36 checksums, 37-state CGST+SGST vs. IGST routing, HSN tariff lookups, Sec 17(5) ITC eligibility, duplicate checks, and exact Decimal math.',
    filesUsed: ['backend/rule_engine.py', 'backend/database.py', 'backend/config.py'],
    whyWeChoseIt:
      'LLMs must never do accounting math. Pure Decimal arithmetic against SQLite guarantees 100% reproducible, audit-grade rupee precision.',
  },
  {
    id: 'ai',
    step: '05',
    title: 'Grounded AI Engine',
    subtitle: 'Multi-Model + 0% Hallucination',
    badges: ['google-genai', 'gemini-4-hydrogen', 'Fallback Chain'],
    icon: Sparkles,
    exactRole:
      'Extracts unstructured fields and drafts plain-English clerk explanations & vendor dispute notices strictly from retrieved SQLite violations, verifying every cited_rule_id in Python.',
    filesUsed: ['backend/advisor.py', 'backend/extractor.py', 'backend/config.py'],
    whyWeChoseIt:
      'Official google-genai SDK with thinking_level="low", ordered model fallback (503/429 resilient), and deterministic safety net ensures zero crashes and 0% hallucinated citations.',
  },
];

const FALLBACK_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
];

export function ArchitectureStackView({ health, apiOnline }: ArchitectureStackViewProps) {
  const [selectedId, setSelectedId] = useState<string>('core');
  const selectedLayer = STACK_LAYERS.find((l) => l.id === selectedId) || STACK_LAYERS[0];

  return (
    <div className="p-5 space-y-5 max-w-7xl mx-auto">
      {/* Top Hero */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-950 text-[11px] font-medium text-zinc-300">
            <span
              className={`w-2 h-2 rounded-full ${
                apiOnline ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            <span>{apiOnline ? 'API Healthy' : 'API Offline'}</span>
            <span className="text-zinc-600">•</span>
            <span className="font-mono-tabular text-zinc-400">
              {health ? `${health.rules_count} GST Rules / ${health.hsn_count} HSN` : '12 / 35'}
            </span>
          </div>

          <h2 className="text-xl font-semibold text-zinc-100">
            Deterministic Python + Grounded LLM Architecture
          </h2>
          <p className="text-[13px] text-zinc-400 leading-relaxed max-w-2xl">
            LedgerGuard separates probabilistic document perception from statutory GST compliance.
            Gemini extracts raw fields and drafts vendor notices, while a pure-Python{' '}
            <span className="font-mono-tabular text-zinc-200">Decimal</span> engine audits every
            rupee against SQLite—stripping any unverified{' '}
            <span className="font-mono-tabular text-zinc-200">[GST-Rxx]</span> citation so
            hallucinated citations stay at <span className="font-mono-tabular text-emerald-400">0%</span>.
          </p>

          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Active Free-Tier Fallback Chain
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {FALLBACK_CHAIN.map((model, idx) => (
                <div key={model} className="flex items-center gap-1.5">
                  <span
                    className={`font-mono-tabular text-[11px] px-2 py-0.5 rounded border ${
                      idx === 0
                        ? 'border-sky-500/30 bg-sky-500/10 text-sky-400'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    {model}
                  </span>
                  {idx < FALLBACK_CHAIN.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-zinc-600" />
                  )}
                </div>
              ))}
              <ArrowRight className="w-3 h-3 text-zinc-600" />
              <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                Deterministic Safety Net
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <ThreeComplianceOrb status={apiOnline ? 'SAFE_TO_FILE' : 'idle'} className="h-64" />
        </div>
      </div>

      {/* Interactive 5-Layer Architecture Flow */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Interactive Architecture Flow (Select any layer to inspect)
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Zero LLM Arithmetic</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
          {STACK_LAYERS.map((layer, idx) => {
            const Icon = layer.icon;
            const isSelected = layer.id === selectedId;
            return (
              <div key={layer.id} className="relative flex items-stretch">
                <button
                  type="button"
                  onClick={() => setSelectedId(layer.id)}
                  className={`w-full text-left rounded-lg border p-3.5 flex flex-col justify-between transition-all duration-150 ${
                    isSelected
                      ? 'border-sky-500/50 bg-zinc-900 ring-1 ring-sky-500/20'
                      : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-mono-tabular text-[11px] text-zinc-500">
                        {layer.step}
                      </span>
                      <Icon
                        className={`w-4 h-4 ${
                          isSelected ? 'text-sky-400' : 'text-zinc-400'
                        }`}
                        strokeWidth={1.75}
                      />
                    </div>
                    <div className="text-[13px] font-semibold text-zinc-100">{layer.title}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">{layer.subtitle}</div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {layer.badges.slice(0, 3).map((b) => (
                      <span
                        key={b}
                        className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-950 text-zinc-300"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </button>

                {idx < STACK_LAYERS.length - 1 && (
                  <div className="hidden md:flex items-center justify-center -mr-2.5 z-10 pointer-events-none">
                    <div className="w-5 h-5 rounded-full border border-zinc-800 bg-zinc-950 flex items-center justify-center">
                      <ArrowRight className="w-3 h-3 text-sky-400 animate-pulse" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Layer Detail Panel */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md border border-sky-500/30 bg-sky-500/10 text-sky-400 flex items-center justify-center">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[15px] font-semibold text-zinc-100">
                {selectedLayer.step}. {selectedLayer.title} — {selectedLayer.subtitle}
              </div>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {selectedLayer.badges.map((b) => (
                  <span
                    key={b}
                    className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-950 text-zinc-300"
                  >
                    {b}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
          <div className="rounded-md border border-zinc-800 bg-zinc-950/80 p-3.5 space-y-1.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Exact Role
            </div>
            <p className="text-zinc-200 leading-relaxed">{selectedLayer.exactRole}</p>
          </div>

          <div className="rounded-md border border-zinc-800 bg-zinc-950/80 p-3.5 space-y-1.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Files Used
            </div>
            <ul className="space-y-1">
              {selectedLayer.filesUsed.map((f) => (
                <li
                  key={f}
                  className="font-mono-tabular text-[12px] text-sky-400 truncate"
                  title={f}
                >
                  {f}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border border-zinc-800 bg-zinc-950/80 p-3.5 space-y-1.5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Why We Chose It
            </div>
            <p className="text-zinc-300 leading-relaxed">{selectedLayer.whyWeChoseIt}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
