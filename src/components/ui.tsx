import clsx from "clsx";
import Link from "next/link";
import Image from "next/image";
import type { CSSProperties, ComponentProps, ReactNode } from "react";

export const cx = clsx;

type Variant = "primary" | "secondary" | "ghost" | "danger";
// Materiais dos botões em globals.css (.btn, .btn-primary…): luz no topo, brilho que passa ao apontar, toque que afunda.
const variants: Record<Variant, string> = { primary: "btn-primary", secondary: "btn-secondary", ghost: "btn-ghost", danger: "btn-danger" };
const base = "btn";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(base, variants[variant], className)} {...p} />;
}
export function ButtonLink({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(base, variants[variant], className)} {...p} />;
}

const control = "field";
/** Ocupa a largura toda, a menos que a tela defina uma largura própria (w-40, w-60…). */
const width = (className?: string) => (/(^|\s)(\w+:)?w-/.test(className ?? "") ? "" : "w-full");
export function Input({ className, ...p }: ComponentProps<"input">) { return <input className={cx(control, width(className), className)} {...p} />; }
export function Select({ className, ...p }: ComponentProps<"select">) { return <select className={cx(control, width(className), className)} {...p} />; }
export function Textarea({ className, ...p }: ComponentProps<"textarea">) { return <textarea className={cx(control, width(className), "min-h-24", className)} {...p} />; }

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[12.5px] font-semibold tracking-[0.01em] text-ink-2">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs font-medium text-rec">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-3">{hint}</span> : null}
    </label>
  );
}

export function Panel({ title, action, children, className, padded = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={cx("glass rounded-[var(--radius-panel)]", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em]">{title}</h2>
          {action}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="bm-enter mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow eyebrow-lit mb-3">{eyebrow}</p>}
        <h1 className="title-lunar text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[36px]">{title}</h1>
        {subtitle && <p className="mt-2.5 max-w-3xl text-[14.5px] leading-relaxed text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

type Tone = "neutral" | "motion" | "rec" | "pending" | "done" | "studio";
const tones: Record<Tone, string> = {
  neutral: "bg-white/[0.05] text-ink-2 border-line",
  motion: "bg-motion-soft text-[#B9BBFF] border-motion/40",
  rec: "bg-rec-soft text-rec border-rec/25",
  pending: "bg-pending-soft text-pending border-pending/25",
  done: "bg-done-soft text-done border-done/25",
  studio: "bg-studio text-white border-studio-3",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold tracking-[0.01em] whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="relative flex items-start gap-5 overflow-hidden rounded-[var(--radius-panel)] border border-dashed border-line-strong bg-[linear-gradient(180deg,rgb(255_255_255/0.03),transparent)] px-6 py-8">
      {/* A lua da marca em miniatura, com o lado escuro sumindo na noite */}
      <span aria-hidden className="mt-0.5 hidden h-14 w-14 shrink-0 rounded-full bg-[url(/marca/lua-azul-320.webp)] bg-cover opacity-90 shadow-[0_0_34px_-6px_rgb(46_46_224/0.85)] sm:block" />
      <div className="flex min-w-0 flex-col items-start gap-2">
        <p className="font-display text-base font-semibold">{title}</p>
        {description && <p className="max-w-prose text-sm leading-relaxed text-ink-2">{description}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

export function Notice({ tone = "motion", children }: { tone?: "motion" | "rec" | "pending" | "done"; children: ReactNode }) {
  const t = { motion: "border-motion/35 bg-motion-soft text-ink before:bg-motion-dark", rec: "border-rec/35 bg-rec-soft text-ink before:bg-rec", pending: "border-pending/35 bg-pending-soft text-ink before:bg-pending", done: "border-done/35 bg-done-soft text-ink before:bg-done" }[tone];
  return <div role="status" className={cx("bm-enter relative overflow-hidden rounded-[var(--radius-control)] border px-4 py-3 pl-5 text-sm leading-relaxed before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:shadow-[0_0_12px_currentColor]", t)}>{children}</div>;
}

export function FormMessage({ state }: { state: { ok: boolean; message?: string } | null }) {
  if (!state?.message) return null;
  return <p role={state.ok ? "status" : "alert"} className={cx("bm-enter inline-flex items-center gap-2 text-sm font-medium", state.ok ? "text-done" : "text-rec")}><span aria-hidden className="dot" />{state.message}</p>;
}

/** Tabela responsiva: em telas pequenas vira rolagem horizontal, sem quebrar o layout. */
export function Table({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-[linear-gradient(90deg,rgb(130_136_255/0.07),rgb(130_136_255/0.02)_60%,transparent)]">{children}</table></div>;
}
export const th = "px-4 py-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-3 border-b border-line bg-[linear-gradient(180deg,rgb(255_255_255/0.035),rgb(255_255_255/0.01))]";
export const td = "px-4 py-3.5 border-b border-line align-middle";

export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: "rec" | "pending" | "done" }) {
  return (
    <div className="min-w-0">
      <p className="text-[12.5px] font-medium text-ink-3">{label}</p>
      <p className={cx("mt-1 font-display text-[24px] font-semibold tabular leading-tight tracking-[-0.025em]", !tone && "title-lunar", tone === "rec" && "text-rec", tone === "pending" && "text-pending", tone === "done" && "text-done")}>{value}</p>
      {note && <p className="mt-0.5 text-xs text-ink-3">{note}</p>}
    </div>
  );
}

/** Abas por link (estado na URL — compartilhável e funciona sem JavaScript). */
export function Tabs({ items, current }: { items: { key: string; label: ReactNode; href: string; count?: number }[]; current: string }) {
  return (
    <nav aria-label="Seções" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
          className={cx("-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors",
            t.key === current ? "border-[var(--dept)] text-ink [text-shadow:0_0_18px_var(--dept)]" : "border-transparent text-ink-3 hover:text-ink")}>
          {t.label}
          {t.count !== undefined && t.count > 0 && <span className="rounded-full bg-white/[0.07] px-1.5 text-[11px] text-ink-2 tabular">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Lista de pares rótulo/valor para fichas e detalhes. */
export function KeyValues({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">{i.label}</dt>
          <dd className="mt-0.5 break-words text-sm">{i.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Indicador grande para cabeçalhos de departamento e painéis executivos. */
export function Kpi({ label, value, hint, tone, href }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "rec" | "pending" | "done" | "muted"; href?: string }) {
  const body = (
    <>
      {/* Brilho do departamento no canto, como a luz que entra pela janela da sala */}
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-[0.22] blur-2xl" style={{ background: "var(--dept)" }} />
      <p className="relative text-[12px] font-medium text-ink-3">{label}</p>
      <p className={cx("relative mt-2 font-display text-[28px] font-semibold leading-none tabular tracking-[-0.03em]", !tone && "title-lunar", tone === "rec" && "text-rec", tone === "pending" && "text-pending", tone === "done" && "text-done", tone === "muted" && "text-ink-3 text-[18px]")}>{value}</p>
      {hint && <p className="relative mt-2.5 text-[12px] leading-snug text-ink-3">{hint}</p>}
    </>
  );
  const cls = "glass block overflow-hidden rounded-[var(--radius-panel)] px-4 py-4";
  return href ? <Link href={href} className={cx(cls, "lift")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Esqueleto de carregamento (brilho que corre), no lugar de spinners. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skeleton", className ?? "h-4 w-full")} />;
}

/** Medidor: barra de progresso ou de comparação (cresce ao aparecer, com brilho na ponta). */
export function Meter({ value, max = 100, color, className, label, minVisible = 0 }: { value: number; max?: number; color?: string; className?: string; label?: string; minVisible?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <span className={cx("meter", className)} style={color ? ({ ["--meter" as string]: color } as CSSProperties) : undefined}
      role={label ? "meter" : undefined} aria-label={label} aria-valuenow={label ? value : undefined} aria-valuemin={label ? 0 : undefined} aria-valuemax={label ? max : undefined}>
      <i style={{ width: `${pct}%`, minWidth: value > 0 ? minVisible : 0 }} />
    </span>
  );
}

/** Logo oficial da Bluemotion (arquivo original, sem recriação). Feita para fundos escuros: o wordmark é branco. */
export function BrandLogo({ width = 188, className, priority }: { width?: number; className?: string; priority?: boolean }) {
  return <Image src="/marca/bluemotion-logo.png" alt="Bluemotion marketing" width={width} height={Math.round((width * 196) / 837)} unoptimized priority={priority} className={cx("select-none", className)} draggable={false} />;
}

/** Símbolo da logo oficial (a lua), recortado do arquivo original, para espaços onde o lockup não cabe. */
export function BrandSymbol({ size = 36, className }: { size?: number; className?: string }) {
  return <Image src="/marca/bluemotion-simbolo.png" alt="Bluemotion" width={size} height={size} unoptimized className={cx("select-none", className)} draggable={false} />;
}

/** Indicador de carregamento da marca: a lua com um satélite em órbita. */
export function Orbit({ label = "Carregando", className }: { label?: string; className?: string }) {
  return (
    <span role="status" className={cx("orbit inline-block", className)}>
      <span className="orbit__moon" /><span className="orbit__ring" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
