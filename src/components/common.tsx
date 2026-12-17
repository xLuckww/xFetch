import { useCallback, useRef, useState, type ReactNode } from 'react';

export const cardClass = 'bg-bg rounded-xl border border-border-light p-5';
export const cardTitleClass = 'text-[15px] font-semibold text-text-primary';
export const labelClass = 'block text-[13px] font-medium text-text-primary mb-1.5';
export const hintClass = 'mt-1.5 text-[11px] text-text-muted';
export const inputClass =
  'w-full h-9 px-3 bg-bg-secondary border border-border rounded-lg text-[13px] text-text-primary placeholder:text-text-muted outline-none focus:border-accent focus:bg-bg disabled:opacity-50 disabled:cursor-not-allowed';
export const selectClass = `${inputClass} cursor-pointer`;
export const secondaryBtnClass =
  'h-9 px-4 bg-bg-secondary hover:bg-bg-tertiary active:bg-border-light text-text-primary border border-border rounded-lg text-[13px] font-medium cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-bg-secondary';
export const linkBtnClass =
  'h-7 px-2 bg-transparent hover:bg-accent-light active:bg-accent/15 text-accent border-0 rounded-md text-xs font-medium cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent';
export const dangerLinkBtnClass =
  'h-7 px-2 bg-transparent hover:bg-error-light text-error border-0 rounded-md text-xs font-medium cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent';
export const mutedLinkBtnClass =
  'h-7 px-2 bg-transparent hover:bg-bg-secondary hover:text-text-secondary text-text-muted border-0 rounded-md text-xs font-medium cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent';

const PRIMARY_SIZE = {
  sm: 'h-[30px] px-3.5 rounded-lg text-xs',
  md: 'h-9 px-5 rounded-lg text-[13px]',
  lg: 'h-11 px-5 rounded-[10px] text-[15px]',
} as const;

export function primaryBtnClass(size: keyof typeof PRIMARY_SIZE = 'md', extra = ''): string {
  return `bg-accent hover:bg-accent-hover active:bg-accent-active text-white font-semibold border-0 cursor-pointer shrink-0 inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-accent ${PRIMARY_SIZE[size]} ${extra}`.trim();
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-bold text-text-primary tracking-[-0.01em]">{title}</h1>
      <p className="text-[13px] text-text-secondary mt-1">{subtitle}</p>
      {children}
    </div>
  );
}

const NOTICE_TONES = {
  info: 'bg-accent-info text-text-secondary',
  warning: 'bg-warning-light text-warning-text',
  error: 'bg-error-light text-error',
} as const;

export function Notice({ tone = 'info', className = '', children }: { tone?: keyof typeof NOTICE_TONES; className?: string; children: ReactNode }) {
  return (
    <div className={`mt-2.5 px-3.5 py-2.5 rounded-lg text-xs leading-relaxed whitespace-pre-wrap break-words ${NOTICE_TONES[tone]} ${className}`.trim()}>
      {children}
    </div>
  );
}

export type BadgeTone = 'accent' | 'success' | 'warning' | 'error' | 'neutral';

const BADGE_TONES: Record<BadgeTone, string> = {
  accent: 'bg-accent-light text-accent',
  success: 'bg-success-light text-success',
  warning: 'bg-warning-light text-warning',
  error: 'bg-error-light text-error',
  neutral: 'bg-divider text-text-secondary',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={`px-2 py-0.5 rounded-[10px] text-[11px] font-medium shrink-0 whitespace-nowrap ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Switch({ checked, onChange, disabled = false }: { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`w-11 min-w-11 h-[26px] rounded-[13px] border-0 relative shrink-0 p-0 appearance-none transition-colors duration-200 ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      } ${checked ? 'bg-accent hover:bg-accent-hover' : 'bg-control-off hover:bg-border'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-[22px] h-[22px] bg-white rounded-full shadow-xs transition-transform duration-200 ${
          checked ? 'translate-x-[18px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SwitchRow({ label, desc, checked, onChange, last = false, disabled = false }: {
  label: string; desc: string; checked: boolean; onChange: (checked: boolean) => void; last?: boolean; disabled?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between py-3.5 ${last ? '' : 'border-b border-divider'}`}>
      <div className="flex-1 mr-4">
        <div className="text-[13px] font-medium text-text-primary">{label}</div>
        <div className="text-xs text-text-secondary mt-0.5">{desc}</div>
      </div>
      <Switch checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

export function Radio({ checked, square = false }: { checked: boolean; square?: boolean }) {
  return (
    <div
      className={`w-4 h-4 border-2 flex items-center justify-center shrink-0 transition-colors ${
        square ? 'rounded-[4px]' : 'rounded-full'
      } ${checked ? 'border-accent' : 'border-control-off'} ${square && checked ? 'bg-accent' : 'bg-transparent'}`}
    >
      {checked && !square && <div className="w-2 h-2 rounded-full bg-accent" />}
      {checked && square && (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      )}
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="animate-spin shrink-0">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

const PROGRESS_TONES = {
  accent: 'bg-accent',
  warning: 'bg-warning',
  success: 'bg-success',
} as const;

export function ProgressLine({ percent, tone = 'accent' }: { percent: number | null; tone?: keyof typeof PROGRESS_TONES }) {
  return (
    <div className="h-1 bg-divider rounded-xs overflow-hidden">
      <div className={`h-full rounded-xs transition-[width] duration-300 ${PROGRESS_TONES[tone]}`} style={{ width: `${percent ?? 0}%` }} />
    </div>
  );
}

/** Lightweight toast: render `toast` somewhere in the page and call `show(text)` */
export function useToast() {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((message: string) => {
    setText(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), 2000);
  }, []);
  const toast = text && (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 px-5 py-2.5 bg-text-primary text-white rounded-lg text-[13px] font-medium shadow-lg z-[9999] flex items-center gap-2">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" strokeWidth="2"><path d="M20 6L9 17l-5-5" /></svg>
      {text}
    </div>
  );
  return { toast, show };
}
