import type { ReactNode } from 'react';

export type BadgeTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'critical'
  | 'info';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  success: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  warning: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  danger: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  critical: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  info: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
};

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  /** Render content in tabular monospace */
  mono?: boolean;
  className?: string;
  title?: string;
}

/** Compact status pill with consistent tones. */
export function Badge({
  tone = 'neutral',
  children,
  mono = false,
  className = '',
  title,
}: BadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap ${
        mono ? 'font-mono-tabular' : ''
      } ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** Severity -> tone mapping */
export const severityTone = (severity: string): BadgeTone =>
  severity === 'CRITICAL' ? 'critical' : severity === 'WARNING' ? 'warning' : 'neutral';

/** Verdict -> tone mapping */
export const verdictTone = (verdict: string): BadgeTone =>
  verdict === 'SAFE_TO_FILE'
    ? 'success'
    : verdict === 'FIX_REQUIRED'
      ? 'warning'
      : verdict === 'ESCALATE_TO_CA'
        ? 'danger'
        : 'neutral';
