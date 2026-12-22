import { clsx } from "clsx";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export const cn = clsx;

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean; icon?: ReactNode }>(
  ({ variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all select-none whitespace-nowrap",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        "disabled:opacity-50 disabled:pointer-events-none active:scale-[.98]",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-9 px-4 text-sm",
        size === "lg" && "h-11 px-5 text-[15px]",
        variant === "primary" && "text-white bg-gradient-to-br from-indigo-500 to-indigo-600 hover:from-violet-400 hover:to-indigo-500 shadow-[0_6px_24px_-8px_rgba(124,58,237,.7)]",
        variant === "secondary" && "bg-panel-2 text-ink border border-line hover:border-line-strong hover:bg-panel",
        variant === "outline" && "border border-line-strong text-ink hover:bg-panel-2",
        variant === "ghost" && "text-ink-2 hover:text-ink hover:bg-panel-2",
        variant === "danger" && "text-bad border border-bad/30 hover:bg-bad/10",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  ),
);

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-line bg-panel", className)} {...rest}>{children}</div>;
}

export function SectionTitle({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-4">
      <div>
        <h2 className="text-[15px] font-semibold text-ink tracking-tight">{title}</h2>
        {subtitle && <p className="text-[13px] text-ink-3 mt-0.5">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

const tones = {
  neutral: "bg-panel-2 text-ink-2 border-line",
  accent: "bg-accent-soft text-accent border-accent/25",
  ok: "bg-ok/10 text-ok border-ok/25",
  warn: "bg-warn/10 text-warn border-warn/25",
  bad: "bg-bad/10 text-bad border-bad/25",
  info: "bg-info/10 text-info border-info/25",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "neutral", children, className, dot, title }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-5", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function StatusDot({ status }: { status: "pending" | "running" | "done" | "failed" | "skipped" | "active" }) {
  const c = {
    pending: "bg-ink-3/50",
    running: "bg-accent animate-pulse-dot shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_20%,transparent)]",
    active: "bg-accent animate-pulse-dot",
    done: "bg-ok",
    failed: "bg-bad",
    skipped: "bg-ink-3/30",
  }[status];
  return <span className={cn("inline-block size-2 rounded-full shrink-0", c)} />;
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between">
      <span className="text-[13px] font-medium text-ink">{children}</span>
      {hint && <span className="text-[12px] text-ink-3">{hint}</span>}
    </div>
  );
}
const field = "w-full rounded-lg border border-line bg-panel-2/60 px-3 text-sm text-ink placeholder:text-ink-3 outline-none transition focus:border-accent/60 focus:ring-4 focus:ring-accent/10";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(field, "h-10", className)} {...p} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, "py-2.5 leading-6 resize-y", className)} {...p} />);
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(field, "h-9 pr-8 appearance-none bg-[length:16px] bg-no-repeat bg-[right_8px_center] cursor-pointer", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...p}>{children}</select>;
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-1 rounded-xl border border-line bg-panel p-1", className)}>
      {items.map((it) => (
        <button key={it.value} onClick={() => onChange(it.value)}
          className={cn("relative h-8 rounded-lg px-3 text-[13px] font-medium transition-colors", value === it.value ? "text-ink" : "text-ink-3 hover:text-ink-2")}>
          {value === it.value && <motion.span layoutId={"tab-" + items.map((i) => i.value).join()} className="absolute inset-0 rounded-lg bg-panel-2 border border-line" transition={{ type: "spring", duration: 0.35, bounce: 0.15 }} />}
          <span className="relative flex items-center gap-1.5">{it.label}{it.count != null && <span className="text-[11px] text-ink-3 tabular-nums">{it.count}</span>}</span>
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", duration: 0.4, bounce: 0.15 }}
            className={cn("relative w-full rounded-2xl border border-line bg-panel shadow-2xl", wide ? "max-w-4xl" : "max-w-lg")}>
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
              <div><h3 className="text-[15px] font-semibold">{title}</h3>{subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}</div>
              <button onClick={onClose} className="rounded-md p-1 text-ink-3 hover:bg-panel-2 hover:text-ink"><X className="size-4" /></button>
            </div>
            <div className="p-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({ open, onClose, title, subtitle, children, right }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; right?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ type: "spring", duration: 0.4, bounce: 0.1 }}
            className="absolute right-0 top-0 h-full w-full max-w-2xl border-l border-line bg-panel shadow-2xl flex flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
              <div className="min-w-0">{typeof title === "string" ? <h3 className="text-[15px] font-semibold">{title}</h3> : title}{subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}</div>
              <div className="flex items-center gap-2">{right}<button onClick={onClose} className="rounded-md p-1 text-ink-3 hover:bg-panel-2 hover:text-ink"><X className="size-4" /></button></div>
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6">
      <div className="mb-4 grid size-12 place-items-center rounded-2xl border border-line bg-panel-2 text-ink-3">{icon}</div>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "accent" | "warn" | "bad" | "ok" }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <div className="text-[12px] font-medium text-ink-3">{label}</div>
      <div className={cn("mt-1.5 text-2xl font-semibold tracking-tight tabular-nums", tone === "accent" && "text-gradient", tone === "warn" && "text-warn", tone === "bad" && "text-bad", tone === "ok" && "text-ok")}>{value}</div>
      {sub && <div className="mt-1 text-[12px] text-ink-3">{sub}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-3">{children}</kbd>;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="inline-flex items-center gap-2.5 text-[13px] text-ink-2">
      <span className={cn("relative h-5 w-9 rounded-full transition-colors", checked ? "bg-accent" : "bg-line-strong")}>
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </span>
      {label}
    </button>
  );
}
