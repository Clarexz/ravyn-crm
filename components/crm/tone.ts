import { AlertTriangle, CheckCircle2, MinusCircle, XCircle, type LucideIcon } from "lucide-react";

export type Tone = "good" | "warn" | "bad" | "neutral";

// Semaforo del dashboard: siempre color + icono + texto (nunca solo color). Usa los tokens de estado de globals.css.
export const TONE: Record<Tone, { icon: LucideIcon; label: string; chip: string; bar: string }> = {
  good: { icon: CheckCircle2, label: "Bien", chip: "bg-[var(--state-confirmed-bg)] text-[var(--state-confirmed-text)]", bar: "bg-[var(--state-confirmed-text)]" },
  warn: { icon: AlertTriangle, label: "Atención", chip: "bg-[var(--state-pending-bg)] text-[var(--state-pending-text)]", bar: "bg-[var(--state-pending-text)]" },
  bad: { icon: XCircle, label: "Crítico", chip: "bg-[var(--state-cancelled-bg)] text-[var(--state-cancelled-text)]", bar: "bg-[var(--state-cancelled-text)]" },
  neutral: { icon: MinusCircle, label: "Sin datos", chip: "bg-[var(--bg-surface)] text-[var(--text-secondary)]", bar: "bg-[var(--border-strong)]" },
};
