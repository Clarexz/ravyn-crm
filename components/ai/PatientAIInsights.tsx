"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Zap, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { AIEmailComposer } from "./AIEmailComposer";
import { patientScore } from "@/lib/ai/routeContext";

interface Props {
  patientName: string;
  patientId?: string;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

const ACTIONS = [
  "Ofrecer limpieza + blanqueamiento con 10% de descuento",
  "Dar seguimiento al presupuesto de ortodoncia con plan de pagos",
  "Agendar revisión preventiva y radiografía de control",
  "Proponer consulta de valoración para implante",
];
const SIGNALS = [
  "Abrió los últimos 3 recordatorios",
  "Presupuesto pendiente de $8,500 MXN",
  "Visitó la página de tratamientos 2 veces esta semana",
  "No ha agendado cita en 5 meses",
  "Respondió positivamente por WhatsApp",
  "Asistió puntualmente a sus últimas 4 citas",
];

const scoreColor = (s: number) => (s >= 75 ? "#10b981" : s >= 45 ? "#f59e0b" : "#ef4444");

export function PatientAIInsights({ patientName, patientId }: Props) {
  const [open, setOpen] = useState(false);
  const h = hash(`${patientName}${patientId ?? ""}`);
  const score = patientScore(patientId ?? "", patientName);
  const prob = Math.min(96, Math.max(12, score - 6 + ((h >> 3) % 12)));
  const ltv = 6000 + ((h >> 5) % 40) * 1000;
  const churn = score >= 70 ? "Bajo" : score >= 45 ? "Medio" : "Alto";
  const churnCls = churn === "Bajo" ? "text-emerald-500" : churn === "Medio" ? "text-amber-500" : "text-red-500";
  const action = ACTIONS[h % ACTIONS.length];
  const signals = [0, 1, 2].map((i) => SIGNALS[(h + i * 2) % SIGNALS.length]);
  const R = 42, C = 2 * Math.PI * R;
  const col = scoreColor(score);

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-3xl p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet-500" /> Insights de IA
        </p>
        <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-violet-500/15 text-violet-500">Actualizado hace 2 min</span>
      </div>

      <div className="flex items-center gap-5">
        <div className="relative w-28 h-28 shrink-0">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" stroke="var(--border-default)" strokeWidth="9" />
            <motion.circle cx="50" cy="50" r={R} fill="none" stroke={col} strokeWidth="9" strokeLinecap="round"
              strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - score / 100) }} transition={{ duration: 1, ease: "easeOut" }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-black text-[var(--text-primary)]">{score}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Lead score</span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 text-sm flex-1">
          <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Prob. de cierre</span><b className="text-[var(--text-primary)]">{prob}%</b></div>
          <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Valor de vida est.</span><b className="text-[var(--text-primary)]">${ltv.toLocaleString("es-MX")} MXN</b></div>
          <div className="flex justify-between"><span className="text-[var(--text-secondary)]">Riesgo de fuga</span><b className={cn(churnCls)}>{churn}</b></div>
        </div>
      </div>

      <div className="rounded-2xl p-4 bg-gradient-to-r from-violet-500/10 to-sky-500/10 border border-violet-500/20">
        <p className="text-[11px] font-bold uppercase tracking-widest text-violet-500 flex items-center gap-1 mb-1"><Zap className="w-3 h-3" /> Siguiente mejor acción</p>
        <p className="text-sm font-semibold text-[var(--text-primary)] mb-3">{action}</p>
        <button onClick={() => setOpen(true)} className="h-9 px-4 rounded-xl text-xs font-bold text-white flex items-center gap-2 bg-gradient-to-r from-violet-500 to-sky-500 hover:opacity-90">
          <Sparkles className="w-4 h-4" /> Redactar correo con IA
        </button>
      </div>

      <div>
        <p className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">Señales detectadas</p>
        <ul className="space-y-1.5">
          {signals.map((s) => (
            <li key={s} className="text-sm text-[var(--text-primary)] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 text-amber-500 shrink-0" />{s}
            </li>
          ))}
        </ul>
      </div>

      <AIEmailComposer open={open} onOpenChange={setOpen} patientName={patientName} context={action} />
    </div>
  );
}
