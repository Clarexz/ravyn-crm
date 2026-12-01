"use client";

import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { hashScore } from "@/lib/ai/routeContext";

const LEVELS = [
  { min: 70, label: "IA: alta prioridad", cls: "bg-rose-500/10 text-rose-500 border-rose-500/20" },
  { min: 40, label: "IA: seguimiento sugerido", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  { min: 0, label: "IA: estable", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
];

const CLOSE_LEVELS = [
  { min: 70, label: "Cierre probable", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
  { min: 40, label: "Requiere seguimiento", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  { min: 0, label: "Riesgo de perderse", cls: "bg-rose-500/10 text-rose-500 border-rose-500/20" },
];

/** Insignia de IA simulada y determinista para una fila (modo demo). */
export function AIBadge({ seed, variant = "priority", className }: { seed: string; variant?: "priority" | "close"; className?: string }) {
  const score = hashScore(seed);
  const level = (variant === "close" ? CLOSE_LEVELS : LEVELS).find((l) => score >= l.min)!;
  const text = `${level.label} · ${Math.max(score, 12)}${variant === "close" ? "%" : ""}`;
  const agent = variant === "close" ? "Ventas" : "Recepcionista";
  return (
    <span
      title={`Calculado por el agente ${agent} de Ravyn AI`}
      data-testid="ai-badge"
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider",
        level.cls,
        className
      )}
    >
      <Sparkles className="h-2.5 w-2.5" />
      {text}
    </span>
  );
}
