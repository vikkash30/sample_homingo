import { useEffect, useState } from 'react';
import { Check, Cpu, Database, FileSearch, Loader2, Sparkles, XCircle } from 'lucide-react';
import type { AuditResponse } from '../types/audit';

interface PipelineStepperProps {
  isAuditing: boolean;
  audit: AuditResponse | null;
  hasError: boolean;
}

const STEPS = [
  { id: 1, label: '1. PyMuPDF Extract', Icon: FileSearch },
  { id: 2, label: '2. SQLite GST Rules', Icon: Database },
  { id: 3, label: '3. Decimal Math Audit', Icon: Cpu },
  { id: 4, label: '4. Gemini Grounded Draft', Icon: Sparkles },
];

export function PipelineStepper({ isAuditing, audit, hasError }: PipelineStepperProps) {
  const [activeStage, setActiveStage] = useState<number>(0);

  useEffect(() => {
    if (!isAuditing) {
      setActiveStage(audit ? 4 : 0);
      return;
    }

    setActiveStage(1);
    const t1 = window.setTimeout(() => setActiveStage(2), 320);
    const t2 = window.setTimeout(() => setActiveStage(3), 680);
    const t3 = window.setTimeout(() => setActiveStage(4), 1080);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isAuditing, audit]);

  const modelLabel = audit?.model_used || audit?.token_usage.model || '';

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
        {STEPS.map((step, idx) => {
          const Icon = step.Icon;
          const isComplete = !isAuditing && !hasError && Boolean(audit);
          const isStepDone = isComplete || (isAuditing && activeStage > step.id);
          const isStepActive = isAuditing && activeStage === step.id;
          const isStepError = !isAuditing && hasError && step.id === Math.max(activeStage, 1);

          return (
            <div key={step.id} className="flex items-center gap-1.5 sm:gap-2">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-all duration-200 whitespace-nowrap ${
                  isStepDone
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                    : isStepActive
                      ? 'border-sky-500/40 bg-sky-500/10 text-sky-400'
                      : isStepError
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                        : 'border-zinc-800 bg-zinc-950/70 text-zinc-500'
                }`}
              >
                {isStepDone ? (
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                ) : isStepActive ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : isStepError ? (
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                )}
                <span>{step.label}</span>
              </div>

              {idx < STEPS.length - 1 && (
                <div
                  className={`hidden sm:block w-4 h-[1px] transition-colors duration-200 ${
                    isStepDone ? 'bg-emerald-500/40' : 'bg-zinc-800'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isAuditing ? (
          <span className="font-mono-tabular text-[11px] text-sky-400 px-2 py-0.5 rounded border border-sky-500/30 bg-sky-500/10">
            Pipeline Running...
          </span>
        ) : audit ? (
          <span className="font-mono-tabular text-[11px] text-zinc-300 px-2.5 py-1 rounded border border-zinc-800 bg-zinc-950 whitespace-nowrap">
            {audit.latency_ms}ms • {modelLabel}
          </span>
        ) : hasError ? (
          <span className="font-mono-tabular text-[11px] text-rose-400 px-2 py-0.5 rounded border border-rose-500/30 bg-rose-500/10">
            Pipeline Halted
          </span>
        ) : (
          <span className="font-mono-tabular text-[11px] text-zinc-500">Idle</span>
        )}
      </div>
    </div>
  );
}
