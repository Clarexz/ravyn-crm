"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Clock, ShieldAlert, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { reviewAction } from "@/components/crm/agents/usePendingActions";
import { canApprove, CRITICAL_ADMIN_ONLY_HINT, payloadOf, type ActionView } from "@/lib/agents/ui";
import { cn } from "@/lib/utils";

type Phase = "loading" | "pending" | "busy" | "approved" | "rejected" | "failed" | "reviewed";

const RISK_LABEL = { low: "Riesgo bajo", medium: "Riesgo medio", high: "Riesgo alto" } as const;

// Aprobacion dentro del chat: el administrador (o staff en acciones no criticas) resuelve sin ir a la bandeja.
export function InlineApproval({ actionId, summary, onResolved }: { actionId: string; summary: string; onResolved?: () => void }) {
  const [action, setAction] = useState<ActionView | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [phase, setPhase] = useState<Phase>("loading");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/agents/actions/${actionId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { action?: ActionView; is_admin?: boolean } | null) => {
        if (!alive) return;
        if (b?.action) {
          setAction(b.action);
          setIsAdmin(b.is_admin === true);
          setPhase(b.action.status === "pending" ? "pending" : "reviewed");
        } else setPhase("pending");
      })
      .catch(() => alive && setPhase("pending"));
    return () => {
      alive = false;
    };
  }, [actionId]);

  const p = action ? payloadOf(action) : null;
  const critical = p?.critical === true;
  const allowed = action ? canApprove(isAdmin, critical) : true;

  const review = async (kind: "approve" | "reject") => {
    setPhase("busy");
    const res = await reviewAction(actionId, kind);
    if (res.ok) {
      if (kind === "reject") {
        setPhase("rejected");
        setNote("Rechazaste la accion; no se ejecuto nada.");
      } else if (res.executed) {
        setPhase("approved");
        setNote("Aprobada y ejecutada.");
      } else {
        setPhase("failed");
        setNote("Se aprobo, pero la ejecucion fallo. Revisa el detalle en la bandeja.");
      }
      onResolved?.();
    } else {
      setPhase(res.status === 409 ? "reviewed" : "pending");
      if (res.status === 409) setNote("Otra persona ya reviso esta accion.");
      else toast.error(res.message);
    }
  };

  const done = phase === "approved" || phase === "rejected" || phase === "failed" || phase === "reviewed";
  const Icon = phase === "approved" ? CheckCircle2 : phase === "rejected" || phase === "failed" ? XCircle : Clock;

  return (
    <div
      data-testid="pending-card"
      data-action-id={actionId}
      data-phase={phase}
      className={cn(
        "mt-2 rounded-2xl border px-4 py-3",
        phase === "approved" ? "border-emerald-500/40 bg-emerald-500/10" : done ? "border-[var(--border-default)] bg-[var(--bg-card-hover)]" : "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {phase === "approved" ? "Accion aprobada" : phase === "rejected" ? "Accion rechazada" : phase === "failed" ? "Fallo la ejecucion" : phase === "reviewed" ? "Accion revisada" : "Accion en espera de aprobacion"}
        {critical && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--destructive)]/10 px-2 py-0.5 text-[var(--destructive)]">
            <ShieldAlert className="h-3 w-3" aria-hidden /> Critica
          </span>
        )}
        {p && <span className="rounded-full border border-[var(--border-default)] px-2 py-0.5 normal-case tracking-normal">{RISK_LABEL[p.risk]}</span>}
      </p>
      <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{p?.summary ?? summary}</p>
      {p?.reason && <p className="mt-1 text-xs text-[var(--text-secondary)]">{p.reason}</p>}
      {note && <p role="status" className="mt-2 text-xs font-semibold text-[var(--text-primary)]">{note}</p>}

      {!done && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="inline-approve"
              disabled={phase === "loading" || phase === "busy" || !allowed}
              title={allowed ? undefined : CRITICAL_ADMIN_ONLY_HINT}
              onClick={() => void review("approve")}
              className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-4 text-xs font-bold text-white transition-opacity disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden /> {phase === "busy" ? "Procesando..." : "Aprobar"}
            </button>
            <button
              type="button"
              data-testid="inline-reject"
              disabled={phase === "loading" || phase === "busy"}
              onClick={() => void review("reject")}
              className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-default)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden /> Rechazar
            </button>
            <Link href="/agents/inbox" className="flex min-h-11 items-center px-2 text-xs font-bold text-[var(--brand-accent)] hover:underline">
              Ver detalle en la bandeja
            </Link>
          </div>
          {!allowed && (
            <p data-testid="admin-only-hint" className="mt-2 text-xs text-[var(--text-secondary)]">
              {CRITICAL_ADMIN_ONLY_HINT}
            </p>
          )}
        </>
      )}
    </div>
  );
}
