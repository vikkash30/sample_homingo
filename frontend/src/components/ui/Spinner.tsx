import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  className?: string;
  size?: number;
  label?: string;
}

/** Accessible loading spinner. */
export function Spinner({ className = '', size = 14, label }: SpinnerProps) {
  return (
    <span className={`inline-flex items-center justify-center ${className}`}>
      <Loader2
        className="animate-spin"
        size={size}
        strokeWidth={2}
        aria-hidden={label ? undefined : true}
        aria-label={label}
        role={label ? 'status' : undefined}
      />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
