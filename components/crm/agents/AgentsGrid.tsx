"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, Wrench } from "lucide-react";
import { useTenant } from "@/components/crm/TenantProvider";
import { usePendingActions } from "@/components/crm/agents/usePendingActions";
import { AGENT_ICONS } from "@/components/crm/agents/agentIcons";
import { buildAgentCatalog } from "@/lib/agents/catalog";
import type { AgentName } from "@/types/database";

// Vista principal del Centro de agentes: una tarjeta por agente; al abrirla se entra a su chat.
export function AgentsGrid() {
  const { labels } = useTenant();
  const catalog = useMemo(() => buildAgentCatalog(labels), [labels]);
  const { actions } = usePendingActions();
  const [enabled, setEnabled] = useState<Partial<Record<AgentName, boolean>>>({});

  useEffect(() => {
    let alive = true;
    fetch("/api/agents/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { config?: { agents?: Record<string, { enabled: boolean }> } } | null) => {
        if (!alive || !b?.config?.agents) return;
        setEnabled(Object.fromEntries(Object.entries(b.config.agents).map(([k, v]) => [k, v.enabled])));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const pendingBy = (id: AgentName) => actions.filter((a) => a.agent_name === id).length;

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="agents-grid">
      {catalog.map((agent) => {
        const Icon = AGENT_ICONS[agent.id];
        const pending = pendingBy(agent.id);
        const off = enabled[agent.id] === false;
        return (
          <li key={agent.id}>
            <Link
              href={`/agents/chat/${agent.id}`}
              data-testid={`agent-card-${agent.id}`}
              aria-label={`Abrir chat con ${agent.label}`}
              className="group flex h-full min-h-[11rem] flex-col gap-4 rounded-3xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--brand-accent)] hover:bg-[var(--bg-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] active:scale-[0.99] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: `${agent.color}22`, color: agent.color }}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
                  <span className={`h-2 w-2 rounded-full ${off ? "bg-[var(--text-muted)]" : "bg-emerald-500"}`} aria-hidden />
                  {off ? "Deshabilitado" : "Activo"}
                </span>
              </div>
              <div className="flex-1 space-y-1">
                <h2 className="text-base font-black tracking-tight text-[var(--text-primary)]">{agent.label}</h2>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{agent.description}</p>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {agent.id === "orchestrator" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] px-2.5 py-1 font-semibold text-[var(--text-secondary)]">
                      Delega en 5 agentes
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] px-2.5 py-1 font-semibold text-[var(--text-secondary)]">
                      <Wrench className="h-3 w-3" aria-hidden />
                      {agent.toolCount} herramientas
                    </span>
                  )}
                  {pending > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700 dark:text-amber-400">
                      <Clock className="h-3 w-3" aria-hidden />
                      {pending} por aprobar
                    </span>
                  )}
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--brand-accent)]" aria-hidden />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
