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

/** Deterministic, fake AI badge for a row. */
export function AIBadge({ seed, variant = "priority", className }: { seed: string; variant?: "priority" | "close"; className?: string }) {
  const score = hashScore(seed);
  const level = (variant === "close" ? CLOSE_LEVELS : LEVELS).find((l) => score >= l.min)!;
  const text = variant === "close" ? `${level.label} · ${Math.max(score, 12)}%` : `${level.label} · ${Math.max(score, 12)}`;
  return (
    <span
      title="Calculado por los agentes de Ravyn AI"
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider whitespace-nowrap",
        level.cls,
        className
      )}
    >
      <Sparkles className="w-2.5 h-2.5" />
      {text}
    </span>
  );
}
