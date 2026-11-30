"use client";

import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { TONE, type Tone } from "@/components/crm/tone";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: Tone;
  /** Si se pasa, la tarjeta es un botón (abre el detalle). */
  onClick?: () => void;
  className?: string;
}

// Tarjeta KPI "de un vistazo": cifra grande, etiqueta corta y estado con icono + texto + color.
export function KpiCard({ title, value, subtitle, icon: Icon, tone = "neutral", onClick, className }: KpiCardProps) {
  const t = TONE[tone];
  const Trend = tone === "bad" ? ArrowDownRight : tone === "good" ? ArrowUpRight : null;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "relative flex min-h-[7.5rem] w-full flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 pl-5 text-left shadow-sm",
        onClick && "cursor-pointer transition-colors hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] motion-safe:active:scale-[0.99]",
        className,
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1.5", t.bar)} aria-hidden />
      <span className="flex items-start justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">{title}</span>
        <Icon className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden />
      </span>
      <span className="mt-3 flex items-end justify-between gap-2">
        <span className="text-4xl font-bold tabular-nums leading-none text-[var(--text-primary)]">{value}</span>
        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold", t.chip)}>
          {Trend ? <Trend className="h-3 w-3" aria-hidden /> : <t.icon className="h-3 w-3" aria-hidden />}
          {t.label}
        </span>
      </span>
      {subtitle && <span className="mt-1.5 text-xs text-[var(--text-secondary)]">{subtitle}</span>}
    </Tag>
  );
}
