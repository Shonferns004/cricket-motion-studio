import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Copy, X } from 'lucide-react';
import { cn, cssAlpha } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'live' | 'outline';
type ButtonSize = 'xs' | 'sm' | 'md';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white border-accent/70 hover:bg-[#b7371c] active:bg-[#a72f16] shadow-[0_1px_0_rgba(255,255,255,0.22)_inset]',
  secondary: 'bg-ink-750 text-paper border-ink-600 hover:bg-ink-700 active:bg-ink-750',
  ghost: 'bg-transparent text-muted border-transparent hover:bg-ink-800 hover:text-paper',
  danger: 'bg-[#fef2f2] text-[#b42318] border-[#efc7c2] hover:bg-[#fde7e3] hover:text-[#8f1c12]',
  live: 'bg-live text-white border-live/60 hover:bg-[#ad1730]',
  outline: 'bg-transparent text-paper border-ink-600 hover:bg-ink-800 hover:border-ink-500',
};

const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-[11px] gap-1 rounded-[4px]',
  sm: 'h-[30px] px-2.5 text-[11.5px] gap-1.5 rounded-[5px]',
  md: 'h-9 px-3.5 text-[12.5px] gap-2 rounded-[6px]',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'sm', icon, loading, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center border font-medium tracking-[0.01em] whitespace-nowrap transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-select/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ink-900 disabled:pointer-events-none disabled:opacity-40',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({
  label,
  active,
  className,
  size = 'sm',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean; size?: 'xs' | 'sm' | 'md' }) {
  const dims = size === 'xs' ? 'h-6 w-6' : size === 'md' ? 'h-9 w-9' : 'h-[30px] w-[30px]';
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-[5px] border border-transparent text-muted transition-colors duration-100 hover:bg-ink-750 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-select/70',
        dims,
        active && 'bg-ink-750 text-paper border-ink-600',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

const fieldBase =
  'w-full rounded-[5px] border border-ink-600 bg-ink-900/80 text-[12px] text-paper placeholder:text-muted transition-colors focus:border-select/60 focus:outline-none focus:ring-1 focus:ring-select/40 disabled:opacity-50';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(fieldBase, 'h-[30px] px-2.5', className)} {...props} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={cn(fieldBase, 'min-h-[72px] resize-y px-2.5 py-2 leading-relaxed', className)} {...props} />;
});

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(fieldBase, 'h-[30px] appearance-none pl-2.5 pr-7', className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
    </div>
  );
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  className,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  className?: string;
  label?: string;
}) {
  const [draft, setDraft] = useState(String(Math.round(value * 100) / 100));
  useEffect(() => setDraft(String(Math.round(value * 100) / 100)), [value]);
  const commit = (raw: string) => {
    const n = Number(raw);
    if (Number.isNaN(n)) {
      setDraft(String(value));
      return;
    }
    let next = n;
    if (min != null) next = Math.max(min, next);
    if (max != null) next = Math.min(max, next);
    onChange(next);
  };
  return (
    <div className={cn('relative', className)}>
      {label && <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</span>}
      <input
        className={cn(fieldBase, 'h-[28px] px-2 text-[11.5px] tabular-nums', label && 'pl-9', suffix && 'pr-7')}
        value={draft}
        inputMode="decimal"
        data-number-field
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit((e.target as HTMLInputElement).value);
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1) * step;
            commit(String(Number(draft) + delta));
          }
        }}
        min={min}
        max={max}
        step={step}
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted">{suffix}</span>}
    </div>
  );
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
}) {
  return (
    <input
      type="range"
      className={cn(
        'h-1 w-full cursor-pointer appearance-none rounded-full bg-ink-600 accent-accent outline-none focus-visible:ring-2 focus-visible:ring-select/60 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-black/20 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-sm',
        className,
      )}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function ColorField({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const safe = value.startsWith('#') ? value : '#ffffff';
  const isToken = value.includes('{');
  const display = isToken ? value.toLowerCase() : value.toUpperCase();
  return (
    <div className={cn('flex h-[28px] items-center gap-1.5 rounded-[5px] border border-ink-600 bg-ink-900/80 px-1.5', className)}>
      <label className="relative h-4 w-4 shrink-0 cursor-pointer overflow-hidden rounded-[3px] border border-white/15">
        <span className="absolute inset-0" style={{ background: safe }} />
        <input
          type="color"
          value={safe}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <input
        className="w-full bg-transparent font-mono text-[10px] text-paper outline-none"
        value={display}
        onChange={(e) => onChange(isToken ? e.target.value.toLowerCase() : e.target.value.toUpperCase())}
        spellCheck={false}
      />
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3">
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-[12px] text-paper">{label}</span>}
          {description && <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{description}</span>}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-[18px] w-8 shrink-0 rounded-full border transition-colors',
          checked ? 'border-accent/70 bg-accent/80' : 'border-ink-600 bg-ink-750',
        )}
      >
        <span
          className={cn(
            'absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border border-black/10 bg-white shadow-sm transition-all',
            checked ? 'left-[16px]' : 'left-[2px]',
          )}
        />
      </button>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Structure                                                           */
/* ------------------------------------------------------------------ */

export function Section({
  title,
  action,
  children,
  className,
  defaultOpen = true,
  dense,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  defaultOpen?: boolean;
  dense?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cn('border-b border-ink-700/80', className)}>
      <div className={cn('flex items-center justify-between gap-2', dense ? 'h-8 px-3' : 'h-9 px-3')}>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted transition-colors hover:text-paper"
        >
          <ChevronDown className={cn('h-3 w-3 transition-transform', !open && '-rotate-90')} />
          {title}
        </button>
        {action}
      </div>
      {open && <div className={cn('pb-3', dense ? 'px-3' : 'px-3')}>{children}</div>}
    </section>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <label htmlFor={htmlFor} className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.09em] text-muted/85">
        <span>{label}</span>
        {hint && <span className="font-normal normal-case tracking-normal text-muted">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'live' | 'ok' | 'cyan' | 'gold';
  className?: string;
}) {
  const tones = {
    neutral: 'border-ink-600 bg-ink-800 text-muted',
    accent: 'border-accent/30 bg-accent/10 text-[#a8361f]',
    live: 'border-live/30 bg-live/10 text-[#a41e32]',
    ok: 'border-ok/25 bg-ok/10 text-ok',
    cyan: 'border-select/25 bg-select/10 text-select',
    gold: 'border-[#b8862a]/30 bg-[#b8862a]/10 text-[#8a6416]',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em]', tones[tone], className)}>
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'ok', pulse }: { tone?: 'ok' | 'live' | 'warn' | 'idle'; pulse?: boolean }) {
  const colors = { ok: 'bg-ok', live: 'bg-live', warn: 'bg-[#b45309]', idle: 'bg-muted/50' };
  return (
    <span className="relative inline-flex h-1.5 w-1.5">
      {pulse && <span className={cn('absolute inset-0 animate-ping rounded-full opacity-60', colors[tone])} />}
      <span className={cn('relative h-1.5 w-1.5 rounded-full', colors[tone])} />
    </span>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-[3px] border border-ink-600 bg-ink-800 px-1 py-[1px] font-sans text-[9px] font-medium text-muted">{children}</kbd>;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-[8px] border border-dashed border-ink-600/80 bg-ink-850/50 px-6 py-10 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <div>
        <p className="text-[14px] font-medium text-paper">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs / modal / toast                                                */
/* ------------------------------------------------------------------ */

export function Tabs({
  tabs,
  value,
  onChange,
  className,
  size = 'sm',
}: {
  tabs: Array<{ value: string; label: string; count?: number; icon?: React.ReactNode }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  size?: 'xs' | 'sm';
}) {
  return (
    <div className={cn('flex items-stretch gap-4 border-b border-ink-700/80', className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            'relative -mb-px flex items-center gap-1.5 border-b px-0.5 font-medium transition-colors',
            size === 'xs' ? 'h-7 text-[11px]' : 'h-8 text-[12px]',
            value === tab.value ? 'border-accent text-paper' : 'border-transparent text-muted hover:text-paper',
          )}
        >
          {tab.icon}
          {tab.label}
          {tab.count != null && <span className="rounded-[3px] bg-ink-750 px-1 py-px text-[9px] tabular-nums text-muted">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/70 p-6 pt-[8vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        className={cn('w-full rounded-[8px] border border-ink-600 bg-ink-850 shadow-[0_30px_90px_rgba(20,24,33,0.22)]', width)}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink-700 px-4 py-3">
          <div>
            <h2 className="text-[13.5px] font-semibold text-paper">{title}</h2>
            {description && <p className="mt-0.5 max-w-md text-[11px] leading-relaxed text-muted">{description}</p>}
          </div>
          <IconButton label="Close" onClick={onClose} size="xs">
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
        <div className="px-4 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-ink-700 px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

const MenuContext = createContext<{ close: () => void }>({ close: () => {} });

export function Menu({ trigger, children, align = 'right' }: { trigger: React.ReactNode; children: React.ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((v) => !v)}>{trigger}</div>
      {open && (
        <MenuContext.Provider value={{ close: () => setOpen(false) }}>
          <div
            className={cn(
              'absolute top-full z-50 mt-1 min-w-[190px] overflow-hidden rounded-[6px] border border-ink-600 bg-ink-850 py-1 shadow-[0_16px_40px_rgba(20,24,33,0.18)]',
              align === 'right' ? 'right-0' : 'left-0',
            )}
          >
            {children}
          </div>
        </MenuContext.Provider>
      )}
    </div>
  );
}

export function MenuItem({
  icon,
  children,
  onClick,
  destructive,
  disabled,
  shortcut,
}: {
  icon?: React.ReactNode;
  children: React.ReactNode;
  onClick?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  shortcut?: string;
}) {
  const { close } = useContext(MenuContext);
  return (
    <button
      disabled={disabled}
      onClick={() => {
        onClick?.();
        close();
      }}
      className={cn(
        'flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11.5px] transition-colors disabled:opacity-40',
        destructive ? 'text-[#b42318] hover:bg-[#fef2f2]' : 'text-paper hover:bg-ink-700',
      )}
    >
      <span className="w-3.5 text-muted">{icon}</span>
      <span className="flex-1">{children}</span>
      {shortcut && <Kbd>{shortcut}</Kbd>}
    </button>
  );
}

export function MenuSeparator() {
  return <div className="my-1 h-px bg-ink-700" />;
}

/* ------------------------------------------------------------------ */
/* Copy button                                                         */
/* ------------------------------------------------------------------ */

export function CopyButton({ value, label = 'Copy', className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="xs"
      variant="outline"
      className={className}
      icon={copied ? <Check className="h-3 w-3 text-ok" /> : <Copy className="h-3 w-3" />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {copied ? 'Copied' : label}
    </Button>
  );
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: 'default' | 'error' | 'ok';
}

const toastListeners = new Set<(items: ToastItem[]) => void>();
let toasts: ToastItem[] = [];

export function toast(title: string, description?: string, tone: ToastItem['tone'] = 'default') {
  const item = { id: `${Date.now()}-${Math.random()}`, title, description, tone };
  toasts = [...toasts, item];
  toastListeners.forEach((l) => l(toasts));
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== item.id);
    toastListeners.forEach((l) => l(toasts));
  }, 4200);
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    toastListeners.add(setItems);
    return () => {
      toastListeners.delete(setItems);
    };
  }, []);
  return createPortal(
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-[300px] flex-col gap-2">
      {items.map((item) => (
        <div
          key={item.id}
          className={cn(
            'pointer-events-auto rounded-[6px] border bg-ink-850 px-3 py-2.5 shadow-[0_14px_40px_rgba(20,24,33,0.14)]',
            item.tone === 'error' ? 'border-live/40' : item.tone === 'ok' ? 'border-ok/30' : 'border-ink-600',
          )}
        >
          <div className="flex items-start gap-2">
            <span className={cn('mt-1 h-1.5 w-1.5 shrink-0 rounded-full', item.tone === 'error' ? 'bg-live' : item.tone === 'ok' ? 'bg-ok' : 'bg-select')} />
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-paper">{item.title}</p>
              {item.description && <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{item.description}</p>}
            </div>
          </div>
        </div>
      ))}
    </div>,
    document.body,
  );
}

export function Progress({ value, tone = 'accent', className }: { value: number; tone?: 'accent' | 'select' | 'ok'; className?: string }) {
  const bg = tone === 'select' ? 'bg-select' : tone === 'ok' ? 'bg-ok' : 'bg-accent';
  return (
    <div className={cn('h-1 w-full overflow-hidden rounded-full bg-ink-700', className)}>
      <div className={cn('h-full rounded-full transition-[width] duration-300', bg)} style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  );
}

export function Segmented({
  options,
  value,
  onChange,
  className,
}: {
  options: Array<{ value: string; label: React.ReactNode; title?: string }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-0.5 rounded-[5px] border border-ink-600 bg-ink-900/70 p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex h-6 flex-1 items-center justify-center rounded-[3px] px-1.5 text-[10px] font-medium transition-colors',
            value === o.value ? 'bg-ink-700 text-paper' : 'text-muted hover:text-paper',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const panelClass = 'rounded-[8px] border border-ink-700 bg-ink-850';
export const tint = (hex: string, alpha: number) => cssAlpha(hex, alpha);
