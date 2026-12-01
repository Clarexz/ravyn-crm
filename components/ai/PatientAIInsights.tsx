"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Zap, AlertTriangle } from "lucide-react";
import { useLabels } from "@/components/crm/TenantProvider";
import { cn } from "@/lib/utils";
import { AIEmailComposer } from "./AIEmailComposer";

interface Props {
  patientName: string;
  patientId?: string;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const scoreColor = (s: number) => (s >= 75 ? "#10b981" : s >= 45 ? "#f59e0b" : "#ef4444");

// Insights simulados (modo demo) del contacto: puntaje, probabilidad de cierre, siguiente mejor acción y señales.
export function PatientAIInsights({ patientName, patientId }: Props) {
  const L = useLabels();
  const [open, setOpen] = useState(false);
  const budget = L.lower(L.budget.singular);
  const booking = L.lower(L.booking.singular);
  const ACTIONS = [
    "Ofrecer un paquete con 10% de descuento",
    `Dar seguimiento al ${budget} pendiente con plan de pagos`,
    `Agendar una ${booking} de seguimiento esta semana`,
    "Proponer una consulta de valoración para el siguiente servicio",
  ];
  const SIGNALS = [
    "Abrió los últimos 3 recordatorios",
    `${L.budget.singular} pendiente de $8,500 MXN`,
    "Visitó la página de servicios 2 veces esta semana",
    `No ha agendado una ${booking} en 5 meses`,
    "Respondió positivamente por WhatsApp",
    `Asistió puntualmente a sus últimas 4 ${L.lower(L.booking.plural)}`,
  ];
  const h = hash(`${patientName}${patientId ?? ""}`);
  const score = 28 + (h % 70);
  const prob = Math.min(96, Math.max(12, score - 6 + ((h >> 3) % 12)));
  const ltv = 6000 + ((h >> 5) % 40) * 1000;
  const churn = score >= 70 ? "Bajo" : score >= 45 ? "Medio" : "Alto";
  const churnCls = churn === "Bajo" ? "text-emerald-500" : churn === "Medio" ? "text-amber-500" : "text-red-500";
  const action = ACTIONS[h % ACTIONS.length];
  const signals = [0, 1, 2].map((i) => SIGNALS[(h + i * 2) % SIGNALS.length]);
  const R = 42;
  const C = 2 * Math.PI * R;
  const col = scoreColor(score);

  return (
    <div data-testid="patient-ai-insights" className="space-y-5 rounded-3xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
          <Sparkles className="h-4 w-4 text-violet-500" /> Insights de IA · agente Ventas
        </p>
        <span className="rounded-full bg-violet-500/15 px-2 py-1 text-[10px] font-bold text-violet-500">Actualizado hace 2 min</span>
      </div>

      <div className="flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" stroke="var(--border-default)" strokeWidth="9" />
            <motion.circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke={col}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - score / 100) }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-black text-[var(--text-primary)]">{score}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Puntaje IA</span>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-1 gap-2 text-sm">
          <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Prob. de cierre</span><b className="text-[var(--text-primary)]">{prob}%</b></div>
          <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Valor de vida est.</span><b className="text-[var(--text-primary)]">${ltv.toLocaleString("es-MX")} MXN</b></div>
          <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Riesgo de fuga</span><b className={cn(churnCls)}>{churn}</b></div>
        </div>
      </div>

      <div className="rounded-2xl border border-violet-500/20 bg-gradient-to-r from-violet-500/10 to-sky-500/10 p-4">
        <p className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-violet-500"><Zap className="h-3 w-3" /> Siguiente mejor acción</p>
        <p className="mb-3 text-sm font-semibold text-[var(--text-primary)]">{action}</p>
        <button
          onClick={() => setOpen(true)}
          className="flex h-9 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-4 text-xs font-bold text-white hover:opacity-90"
        >
          <Sparkles className="h-4 w-4" /> Redactar correo con IA
        </button>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">Señales detectadas</p>
        <ul className="space-y-1.5">
          {signals.map((s) => (
            <li key={s} className="flex items-start gap-2 text-sm text-[var(--text-primary)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              {s}
            </li>
          ))}
        </ul>
      </div>

      <AIEmailComposer open={open} onOpenChange={setOpen} patientName={patientName} context={action} />
    </div>
  );
}
