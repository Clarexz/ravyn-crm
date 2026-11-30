"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, Users, Target, DollarSign, Flame, RefreshCw, Loader2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { AIEmailComposer } from "./AIEmailComposer";

interface Lead { id: number; name: string; treatment: string; score: number; value: number; action: string }

const INITIAL: Lead[] = [
  { id: 1, name: "María Fernanda López", treatment: "Ortodoncia", score: 92, value: 38500, action: "Ofrecer plan de pagos a 12 meses" },
  { id: 2, name: "Carlos Hernández Ruiz", treatment: "Implante", score: 88, value: 24000, action: "Agendar valoración con radiografía 3D" },
  { id: 3, name: "Ana Sofía Martínez", treatment: "Blanqueamiento", score: 81, value: 6800, action: "Enviar promo limpieza + blanqueamiento -10%" },
  { id: 4, name: "Luis Alberto Gómez", treatment: "Endodoncia", score: 74, value: 9200, action: "Recordar cita pendiente de endodoncia" },
  { id: 5, name: "Valeria Ramírez Soto", treatment: "Ortodoncia", score: 69, value: 32000, action: "Dar seguimiento al presupuesto" },
  { id: 6, name: "Jorge Luis Domínguez", treatment: "Limpieza", score: 58, value: 1200, action: "Proponer paquete preventivo anual" },
  { id: 7, name: "Daniela Torres Vega", treatment: "Implante", score: 55, value: 21500, action: "Compartir casos de éxito de implantes" },
  { id: 8, name: "Roberto Castillo Núñez", treatment: "Blanqueamiento", score: 47, value: 5900, action: "Ofrecer descuento por referido" },
  { id: 9, name: "Paola Jiménez Cruz", treatment: "Limpieza", score: 38, value: 1500, action: "Campaña de reactivación por correo" },
  { id: 10, name: "Miguel Ángel Ortega", treatment: "Endodoncia", score: 33, value: 8700, action: "Llamar para reagendar tratamiento" },
  { id: 11, name: "Fernanda Salazar Peña", treatment: "Ortodoncia", score: 26, value: 29000, action: "Reactivar con valoración gratuita" },
  { id: 12, name: "Héctor Medina Aguilar", treatment: "Limpieza", score: 19, value: 1100, action: "Enviar recordatorio de revisión semestral" },
];

type Temp = "Caliente" | "Tibio" | "Frío";
const temp = (s: number): Temp => (s >= 70 ? "Caliente" : s >= 40 ? "Tibio" : "Frío");
const color = (s: number) => (s >= 70 ? "#10b981" : s >= 40 ? "#f59e0b" : "#ef4444");
const emoji: Record<Temp, string> = { Caliente: "🔥", Tibio: "🌤️", Frío: "❄️" };
const mxn = (n: number) => `$${n.toLocaleString("es-MX")} MXN`;
const FILTERS = ["Todos", "Caliente", "Tibio", "Frío"] as const;

const KPIS = [
  { title: "Pacientes analizados", value: "248", icon: Users },
  { title: "Probabilidad media de cierre", value: "64%", icon: Target },
  { title: "Ingreso potencial", value: "$412,800 MXN", icon: DollarSign },
  { title: "Oportunidades calientes", value: "37", icon: Flame },
];

const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

export function LeadScoringClient() {
  const [leads, setLeads] = useState<Lead[]>(INITIAL);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("Todos");
  const [scanning, setScanning] = useState(false);
  const [target, setTarget] = useState<Lead | null>(null);

  const visible = useMemo(() => leads.filter((l) => filter === "Todos" || temp(l.score) === filter), [leads, filter]);

  const dist = useMemo(
    () => Array.from({ length: 5 }, (_, i) => ({
      range: `${i * 20}-${i * 20 + 19 + (i === 4 ? 1 : 0)}`,
      pacientes: [18, 42, 71, 76, 41][i] + leads.filter((l) => Math.min(4, Math.floor(l.score / 20)) === i).length,
      mid: i * 20 + 10,
    })),
    [leads]
  );

  const reanalyze = () => {
    setScanning(true);
    setTimeout(() => {
      setLeads((prev) => prev.map((l) => ({ ...l, score: Math.max(5, Math.min(99, l.score + Math.round((Math.random() - 0.5) * 14))) })).sort((a, b) => b.score - a.score));
      setScanning(false);
      toast.success("✨ Agente Analista actualizó 248 perfiles");
    }, 1500);
  };

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6 p-1">
      <motion.div variants={item} className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-[var(--text-primary)] flex items-center gap-2">
            <Sparkles className="w-7 h-7 text-violet-500" /> Lead Scoring con IA
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">El Agente de Ventas evalúa a cada paciente en tiempo real</p>
        </div>
        <button onClick={reanalyze} disabled={scanning} className="h-11 px-5 rounded-2xl font-bold text-white text-sm flex items-center gap-2 bg-gradient-to-r from-violet-500 to-sky-500 hover:opacity-90 disabled:opacity-70">
          {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {scanning ? "Analizando…" : "Re-analizar con IA"}
        </button>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPIS.map((k) => (
          <motion.div key={k.title} variants={item} className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-3xl p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <p className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest">{k.title}</p>
              <div className="w-10 h-10 rounded-2xl bg-violet-500/15 flex items-center justify-center"><k.icon className="w-5 h-5 text-violet-500" /></div>
            </div>
            <p className="text-2xl font-black text-[var(--text-primary)] mt-3">{k.value}</p>
          </motion.div>
        ))}
      </div>

      <motion.div variants={item} className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-3xl p-6 shadow-sm">
        <p className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-4">Distribución de lead score</p>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dist}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
              <XAxis dataKey="range" stroke="var(--text-muted)" fontSize={12} />
              <YAxis stroke="var(--text-muted)" fontSize={12} />
              <Tooltip contentStyle={{ background: "var(--bg-surface)", border: "1px solid var(--border-default)", borderRadius: 12, color: "var(--text-primary)" }} />
              <Bar dataKey="pacientes" radius={[8, 8, 0, 0]} animationDuration={800}>
                {dist.map((d) => <Cell key={d.range} fill={color(d.mid)} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <motion.div variants={item} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn("px-4 py-1.5 rounded-full text-xs font-bold border transition-all",
            filter === f ? "bg-[var(--brand-accent)] text-white border-transparent" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-default)]")}>
            {f === "Todos" ? "Todos" : `${emoji[f]} ${f}s`}
          </button>
        ))}
      </motion.div>

      <motion.div variants={item} className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-3xl shadow-sm overflow-hidden relative">
        {scanning && (
          <motion.div className="absolute left-0 right-0 h-16 z-10 pointer-events-none bg-gradient-to-b from-transparent via-violet-500/25 to-transparent"
            initial={{ top: "-10%" }} animate={{ top: "100%" }} transition={{ duration: 1.5, ease: "linear" }} />
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-widest text-[var(--text-secondary)] border-b border-[var(--border-default)]">
                {["Paciente", "Score", "Temperatura", "Prob. cierre", "Valor potencial", "Siguiente mejor acción", ""].map((h) => <th key={h} className="px-4 py-3 font-bold whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => {
                const t = temp(l.score);
                return (
                  <motion.tr key={l.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="border-b border-[var(--border-default)] last:border-0 hover:bg-[var(--bg-surface)]">
                    <td className="px-4 py-3"><p className="font-bold text-[var(--text-primary)]">{l.name}</p><p className="text-xs text-[var(--text-muted)]">{l.treatment}</p></td>
                    <td className="px-4 py-3 w-40">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-[var(--border-default)] overflow-hidden"><motion.div className="h-full rounded-full" style={{ background: color(l.score) }} animate={{ width: `${l.score}%` }} transition={{ duration: 0.6 }} /></div>
                        <b className="text-[var(--text-primary)] w-7 text-right">{l.score}</b>
                      </div>
                    </td>
                    <td className="px-4 py-3"><span className="text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ background: `${color(l.score)}22`, color: color(l.score) }}>{emoji[t]} {t}</span></td>
                    <td className="px-4 py-3 font-bold text-[var(--text-primary)]">{Math.min(97, Math.max(8, l.score - 5))}%</td>
                    <td className="px-4 py-3 text-[var(--text-primary)] whitespace-nowrap">{mxn(l.value)}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] min-w-[220px]">{l.action}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => setTarget(l)} className="h-8 px-3 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 bg-gradient-to-r from-violet-500 to-sky-500 hover:opacity-90"><Sparkles className="w-3.5 h-3.5" /> Redactar</button>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>

      <AIEmailComposer open={!!target} onOpenChange={(o) => !o && setTarget(null)} patientName={target?.name ?? ""} context={target?.action} />
    </motion.div>
  );
}
