"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Inbox, KanbanSquare, RefreshCw, Sparkles } from "lucide-react";
import { useTenant } from "@/components/crm/TenantProvider";
import type { Briefing } from "@/lib/agents/analyst";
import { TONE, type Tone } from "@/components/crm/tone";
import { cn } from "@/lib/utils";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; briefing: Briefing };

function isEmpty(b: Briefing): boolean {
  const m = b.metrics;
  return (
    m.pipeline.open_count === 0 &&
    m.first_response.new_contacts === 0 &&
    m.opportunity_conversion.closed === 0 &&
    m.quote_conversion.issued === 0 &&
    m.no_show.completed + m.no_show.no_show === 0 &&
    m.pending_approvals === 0
  );
}

// Widget "Briefing Diario": resumen del Agente Analista. Todo el texto llega ya redactado por el servidor
// y se pinta como texto de React (sin HTML).
export function BriefingCard() {
  const { modules, labels } = useTenant();
  const [state, setState] = useState<State>({ kind: "loading" });
  const pipeline = modules.find((m) => m.id === "pipeline");
  const showPipelineLink = !!pipeline?.active && pipeline.available;

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/briefing", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { briefing: Briefing };
      setState({ kind: "ready", briefing: data.briefing });
    } catch {
      setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section
      data-testid="briefing-card"
      aria-labelledby="briefing-title"
      className="rounded-3xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="briefing-title" className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <Sparkles className="h-4 w-4 text-[var(--brand-accent)]" /> Briefing diario
          <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">Analista</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {showPipelineLink && (
            <Link href="/pipeline" data-testid="briefing-link-pipeline" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-default)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]">
              <KanbanSquare className="h-3.5 w-3.5" /> {labels.pipeline.plural}
            </Link>
          )}
          <Link href="/agents/inbox" data-testid="briefing-link-inbox" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-default)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]">
            <Inbox className="h-3.5 w-3.5" /> Aprobaciones
          </Link>
          <button type="button" aria-label="Actualizar briefing" onClick={() => void load()} className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
            <RefreshCw className={cn("h-3.5 w-3.5", state.kind === "loading" && "motion-safe:animate-spin")} />
          </button>
        </div>
      </div>

      {state.kind === "loading" && (
        <div data-testid="briefing-loading" aria-busy="true" className="mt-6 space-y-3">
          <div className="h-4 w-2/3 motion-safe:animate-pulse rounded bg-[var(--bg-surface)]" />
          <div className="h-4 w-1/2 motion-safe:animate-pulse rounded bg-[var(--bg-surface)]" />
          <div className="h-4 w-3/4 motion-safe:animate-pulse rounded bg-[var(--bg-surface)]" />
        </div>
      )}

      {state.kind === "error" && (
        <div data-testid="briefing-error" role="alert" className="mt-6 rounded-2xl border border-dashed border-[var(--border-default)] p-5 text-sm text-[var(--text-secondary)]">
          No se pudo generar el briefing.{" "}
          <button type="button" onClick={() => void load()} className="font-bold text-[var(--brand-accent)] underline">Reintentar</button>
        </div>
      )}

      {state.kind === "ready" && isEmpty(state.briefing) && (
        <p data-testid="briefing-empty" className="mt-6 rounded-2xl border border-dashed border-[var(--border-default)] p-5 text-sm text-[var(--text-secondary)]">
          Aún no hay datos suficientes para el briefing. Cuando haya {labels.contact.plural.toLowerCase()}, {labels.pipeline.plural.toLowerCase()} y {labels.booking.plural.toLowerCase()}, aparecerán aquí las métricas y las alertas.
        </p>
      )}

      {state.kind === "ready" && !isEmpty(state.briefing) && <BriefingBody briefing={state.briefing} />}
    </section>
  );
}

const SEVERITY = {
  high: { tone: "bad" as Tone, label: "Alta" },
  medium: { tone: "warn" as Tone, label: "Media" },
};

function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
      {children}
      {count !== undefined && <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--text-primary)]">{count}</span>}
    </h3>
  );
}

function BriefingBody({ briefing }: { briefing: Briefing }) {
  const { metrics, alerts, actions } = briefing.sections;
  const worst: Tone = alerts.some((a) => a.severity === "high") ? "bad" : alerts.length > 0 ? "warn" : "good";
  const W = TONE[worst];
  return (
    <div className="mt-5 space-y-6">
      <p data-testid="briefing-headline" className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 text-base font-bold", W.chip)}>
        <W.icon className="h-5 w-5 shrink-0" aria-hidden />
        <span>{briefing.headline}</span>
      </p>

      <ul data-testid="briefing-metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((l) => {
          const t = TONE[l.tone ?? "neutral"];
          return (
            <li key={l.key} className="relative min-w-0 overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 pl-5">
              <span className={cn("absolute inset-y-0 left-0 w-1.5", t.bar)} aria-hidden />
              <p className="flex items-start justify-between gap-2 text-xs font-semibold leading-snug text-[var(--text-secondary)]">
                <span className="min-w-0">{l.label}</span>
                <t.icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.chip.split(" ")[1])} aria-label={t.label} role="img" />
              </p>
              <p className="mt-2 truncate text-2xl font-bold tabular-nums leading-none text-[var(--text-primary)] sm:text-3xl">{l.figure ?? l.value}</p>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{l.detail ?? ""}</p>
            </li>
          );
        })}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle count={alerts.length}>Requiere atención</SectionTitle>
          {alerts.length === 0 ? (
            <p className="flex items-center gap-2 rounded-xl bg-[var(--state-confirmed-bg)] px-3 py-2 text-sm font-semibold text-[var(--state-confirmed-text)]">
              <TONE.good.icon className="h-4 w-4" aria-hidden /> Todo en orden, sin alertas.
            </p>
          ) : (
            <ul data-testid="briefing-alerts" className="space-y-2">
              {alerts.map((a, i) => {
                const sv = SEVERITY[a.severity];
                const t = TONE[sv.tone];
                const body = (
                  <>
                    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide", t.chip)}>
                      <t.icon className="h-3 w-3" aria-hidden /> {sv.label}
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-[var(--text-primary)]">{a.text}</span>
                    {a.href && <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden />}
                  </>
                );
                const cls = "flex min-h-11 items-start gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5";
                return (
                  <li key={i}>
                    {a.href ? (
                      <Link href={a.href} className={cn(cls, "transition-colors hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]")}>{body}</Link>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <SectionTitle count={actions.length}>Qué hacer ahora</SectionTitle>
          <ol data-testid="briefing-actions" className="space-y-2">
            {actions.map((a, i) => {
              const body = (
                <>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--brand-accent-bg)] text-xs font-bold tabular-nums text-[var(--brand-accent-text)]">{i + 1}</span>
                  <span className="min-w-0 flex-1 text-sm text-[var(--text-primary)]">{a.text}</span>
                  {a.href && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--brand-accent)]">Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden /></span>}
                </>
              );
              const cls = "flex min-h-11 items-start gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5";
              return (
                <li key={i}>
                  {a.href ? (
                    <Link href={a.href} className={cn(cls, "transition-colors hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]")}>{body}</Link>
                  ) : (
                    <div className={cls}>{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
