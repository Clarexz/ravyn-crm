"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot,
  Sparkles,
  TrendingUp,
  Headphones,
  LineChart,
  BellRing,
  Activity,
  Cpu,
  Zap,
  ArrowRight,
  FileJson,
  Pause,
  Play,
  ShieldCheck,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import agentsConfig from "@/agents.config.json";
import { useAgentStatus, setAgentStatus } from "@/lib/ai/agentStatus";

type AgentId = "ventas" | "soporte" | "analista" | "seguimiento";

interface AgentCfg {
  id: string;
  name: string;
  enabled: boolean;
  model: string;
  role: string;
  tools: string[];
  triggers: Array<Record<string, unknown>>;
  output: string;
}

const AGENTS = agentsConfig.agents as AgentCfg[];
const FLOW = agentsConfig.orchestration.flow as Array<{
  step: number;
  agent: string;
  action: string;
  handoffTo: string | null;
}>;

const VISUALS: Record<string, { icon: React.ElementType; gradient: string; ring: string; text: string }> = {
  ventas: { icon: TrendingUp, gradient: "from-emerald-500 to-teal-500", ring: "ring-emerald-500/30", text: "text-emerald-500" },
  soporte: { icon: Headphones, gradient: "from-sky-500 to-blue-600", ring: "ring-sky-500/30", text: "text-sky-500" },
  analista: { icon: LineChart, gradient: "from-violet-500 to-fuchsia-500", ring: "ring-violet-500/30", text: "text-violet-500" },
  seguimiento: { icon: BellRing, gradient: "from-amber-500 to-orange-500", ring: "ring-amber-500/30", text: "text-amber-500" },
};
const visual = (id: string) => VISUALS[id] ?? { icon: Bot, gradient: "from-slate-500 to-slate-700", ring: "ring-slate-500/30", text: "text-slate-500" };

const PATIENTS = [
  "María Fernanda López", "José Luis Hernández", "Ana Sofía Ramírez", "Carlos Gutiérrez",
  "Valeria Torres", "Diego Martínez", "Fernanda Castillo", "Luis Ángel Morales",
  "Daniela Ruiz", "Ricardo Navarro", "Paola Jiménez", "Andrés Vázquez",
];

const TEMPLATES: Record<AgentId, string[]> = {
  ventas: [
    "Calculó lead score de {p}: {n}/100 · probabilidad de cierre {q}%",
    "Detectó presupuesto pendiente de {p} ($ {m} MXN) · sugirió descuento 10%",
    "Priorizó a {p} como oportunidad caliente 🔥",
  ],
  soporte: [
    "Respondió por WhatsApp a {p}: horarios y precio de limpieza",
    "Agendó cita de valoración para {p} · mañana 11:30 AM",
    "Reprogramó la cita de {p} a petición del paciente",
  ],
  analista: [
    "Detectó +{q}% de citas de ortodoncia vs. semana anterior",
    "Generó insight: martes 10–12 h es el horario con más asistencia",
    "Actualizó proyección de ingresos del mes: $ {m} MXN",
  ],
  seguimiento: [
    "Envió recordatorio de cita a {p} · confirmó asistencia ✅",
    "Mensaje post-tratamiento enviado a {p}",
    "Reactivó a {p} (inactivo 7 meses) con campaña de limpieza",
  ],
};

const HANDOFF: Record<AgentId, AgentId> = { soporte: "seguimiento", seguimiento: "ventas", ventas: "analista", analista: "ventas" };

interface LogEntry {
  id: number;
  agent: AgentId;
  text: string;
  time: string;
  handoff?: AgentId;
  tokens: number;
  ms: number;
}

const rand = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const nowTime = () => new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function makeEntry(id: number, active: AgentId[]): LogEntry {
  const agent = pick(active);
  const text = pick(TEMPLATES[agent])
    .replace("{p}", pick(PATIENTS))
    .replace("{n}", String(rand(62, 97)))
    .replace("{q}", String(rand(12, 88)))
    .replace("{m}", rand(4, 380).toLocaleString("es-MX") + ",000".slice(0, rand(0, 1) ? 4 : 0));
  return {
    id,
    agent,
    text,
    time: nowTime(),
    handoff: Math.random() < 0.35 ? HANDOFF[agent] : undefined,
    tokens: rand(180, 2400),
    ms: rand(320, 2900),
  };
}

const agentName = (id: string) => AGENTS.find((a) => a.id === id)?.name ?? id;

export function AgentsCenterClient() {
  const { enabled, running } = useAgentStatus();
  const setRunning = (fn: (r: boolean) => boolean) => setAgentStatus((s) => ({ ...s, running: fn(s.running) }));
  const [log, setLog] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({ ventas: 128, soporte: 342, analista: 57, seguimiento: 215 });
  const [busy, setBusy] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [flowStep, setFlowStep] = useState(0);
  const counter = useRef(0);

  const activeIds = useMemo(
    () => AGENTS.filter((a) => enabled[a.id]).map((a) => a.id as AgentId),
    [enabled]
  );

  // Seed log
  useEffect(() => {
    const ids = AGENTS.map((a) => a.id as AgentId);
    setLog(Array.from({ length: 6 }, () => makeEntry(++counter.current, ids)));
  }, []);

  // Live activity feed
  useEffect(() => {
    if (!running || activeIds.length === 0) return;
    const t = setInterval(() => {
      const e = makeEntry(++counter.current, activeIds);
      setBusy(e.agent);
      setLog((prev) => [e, ...prev].slice(0, 30));
      setStats((s) => ({ ...s, [e.agent]: (s[e.agent] ?? 0) + 1 }));
      setTimeout(() => setBusy(null), 1400);
    }, 2600);
    return () => clearInterval(t);
  }, [running, activeIds]);

  // Orchestration flow animation
  useEffect(() => {
    const t = setInterval(() => setFlowStep((s) => (s + 1) % (FLOW.length + 1)), 1500);
    return () => clearInterval(t);
  }, []);

  const total = Object.values(stats).reduce((a, b) => a + b, 0);

  const toggleAgent = (id: string) => {
    const on = !enabled[id];
    setAgentStatus((s) => ({ ...s, enabled: { ...s.enabled, [id]: on } }));
    toast(on ? `✅ ${agentName(id)} activado` : `⏸️ ${agentName(id)} en pausa`, {
      description: "Cambio aplicado al orquestador en tiempo real",
    });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[28px] p-8 bg-gradient-to-br from-[#1A2E45] via-[#1e3a5f] to-[#4c1d95] text-white shadow-xl"
      >
        <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="absolute right-40 -bottom-24 w-72 h-72 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center gap-6 justify-between">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-white/60">
              <span className="relative flex h-2 w-2">
                {running && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />}
                <span className={cn("relative inline-flex rounded-full h-2 w-2", running ? "bg-emerald-400" : "bg-white/40")} />
              </span>
              Orquestador {running ? "en línea" : "en pausa"} · {agentsConfig.orchestration.orchestrator.strategy}
            </div>
            <h1 className="mt-3 text-3xl md:text-4xl font-black tracking-tight flex items-center gap-3">
              <Sparkles className="w-8 h-8 text-fuchsia-300" /> Centro de Agentes IA
            </h1>
            <p className="mt-2 text-white/70 max-w-xl text-sm">
              {activeIds.length} de {AGENTS.length} agentes autónomos trabajando para tu clínica. Configurados desde{" "}
              <code className="px-1.5 py-0.5 rounded bg-white/10 text-fuchsia-200">agents.config.json</code> v{agentsConfig.version}.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 min-w-[320px]">
            {[
              { label: "Tareas hoy", value: total.toLocaleString("es-MX"), icon: CheckCircle2 },
              { label: "Horas ahorradas", value: (total * 0.07).toFixed(1), icon: Clock },
              { label: "Precisión", value: "97.4%", icon: ShieldCheck },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl bg-white/10 backdrop-blur p-4 border border-white/10">
                <k.icon className="w-4 h-4 text-white/60" />
                <div className="mt-2 text-2xl font-black tabular-nums">{k.value}</div>
                <div className="text-[9px] uppercase tracking-widest font-bold text-white/50">{k.label}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-6 flex flex-wrap gap-3">
          <button
            onClick={() => setRunning((r) => !r)}
            className="flex items-center gap-2 h-10 px-5 rounded-xl bg-white text-[#1A2E45] text-[11px] font-black uppercase tracking-widest hover:opacity-90 active:scale-95 transition"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? "Pausar orquestación" : "Reanudar orquestación"}
          </button>
          <button
            onClick={() => setShowJson((s) => !s)}
            className="flex items-center gap-2 h-10 px-5 rounded-xl bg-white/10 border border-white/20 text-[11px] font-black uppercase tracking-widest hover:bg-white/20 active:scale-95 transition"
          >
            <FileJson className="w-4 h-4" /> {showJson ? "Ocultar" : "Ver"} configuración
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
        {showJson && (
          <motion.pre
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-auto max-h-[420px] rounded-3xl bg-[#0b1220] text-emerald-300 text-xs p-6 border border-[var(--border-default)] font-mono"
          >
            {JSON.stringify(agentsConfig, null, 2)}
          </motion.pre>
        )}
      </AnimatePresence>

      {/* Agent cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {AGENTS.map((a, i) => {
          const v = visual(a.id);
          const Icon = v.icon;
          const on = enabled[a.id];
          const isBusy = busy === a.id && on && running;
          return (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * i }}
              className={cn(
                "relative rounded-3xl p-6 bg-[var(--bg-card)] border border-[var(--border-default)] transition-all",
                isBusy && cn("ring-4", v.ring),
                !on && "opacity-50 grayscale"
              )}
            >
              <div className="flex items-start justify-between">
                <div className={cn("w-12 h-12 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-lg", v.gradient)}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
                <button
                  onClick={() => toggleAgent(a.id)}
                  className={cn(
                    "w-11 h-6 rounded-full relative transition-colors",
                    on ? "bg-emerald-500" : "bg-[var(--border-strong)]"
                  )}
                  aria-label="Activar agente"
                >
                  <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
                </button>
              </div>
              <h3 className="mt-4 font-black text-[var(--text-primary)] text-lg leading-tight">{a.name}</h3>
              <div className="mt-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest">
                <Cpu className="w-3 h-3 text-[var(--text-muted)]" />
                <span className="text-[var(--text-muted)]">{a.model}</span>
                <span className={cn("ml-auto flex items-center gap-1", !on ? "text-[var(--text-muted)]" : isBusy ? v.text : "text-emerald-500")}>
                  {!on ? "En pausa" : isBusy ? (<><Zap className="w-3 h-3 animate-pulse" /> Trabajando</>) : "En espera"}
                </span>
              </div>
              <p className="mt-3 text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-3">{a.role}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {a.tools.map((t) => (
                  <span key={t} className="text-[9px] font-bold px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-secondary)] font-mono">
                    {t}
                  </span>
                ))}
              </div>
              <div className="mt-5 pt-4 border-t border-[var(--border-default)] flex items-end justify-between">
                <div>
                  <div className="text-2xl font-black text-[var(--text-primary)] tabular-nums">{stats[a.id] ?? 0}</div>
                  <div className="text-[9px] uppercase tracking-widest font-bold text-[var(--text-muted)]">Tareas completadas</div>
                </div>
                <div className="flex items-end gap-0.5 h-8">
                  {[5, 8, 4, 9, 6, 10, 7].map((h, k) => (
                    <motion.span
                      key={k}
                      animate={isBusy ? { height: [`${h * 8}%`, "100%", `${h * 8}%`] } : { height: `${h * 8}%` }}
                      transition={{ duration: 0.8, repeat: isBusy ? Infinity : 0, delay: k * 0.05 }}
                      className={cn("w-1.5 rounded-full bg-gradient-to-t", v.gradient)}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Live log */}
        <div className="xl:col-span-3 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-default)] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-black text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[var(--brand-accent)]" /> Actividad en tiempo real
            </h2>
            <span className={cn("text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5", running ? "text-emerald-500" : "text-[var(--text-muted)]")}>
              <span className={cn("w-2 h-2 rounded-full", running ? "bg-emerald-500 animate-pulse" : "bg-[var(--text-muted)]")} />
              {running ? "Live" : "Pausado"}
            </span>
          </div>
          <div className="space-y-2 max-h-[440px] overflow-y-auto no-scrollbar pr-1">
            <AnimatePresence initial={false}>
              {log.map((e) => {
                const v = visual(e.agent);
                const Icon = v.icon;
                return (
                  <motion.div
                    key={e.id}
                    layout
                    initial={{ opacity: 0, x: -20, scale: 0.98 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-3 p-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)]"
                  >
                    <div className={cn("w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br flex items-center justify-center", v.gradient)}>
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest">
                        <span className={v.text}>{agentName(e.agent)}</span>
                        <span className="text-[var(--text-muted)] font-mono normal-case tracking-normal">{e.time}</span>
                      </div>
                      <p className="text-sm text-[var(--text-primary)] mt-0.5">{e.text}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] text-[var(--text-muted)] font-mono">
                        <span>{e.tokens} tokens</span>
                        <span>{(e.ms / 1000).toFixed(2)}s</span>
                        {e.handoff && (
                          <span className="flex items-center gap-1 text-fuchsia-500 font-bold">
                            <ArrowRight className="w-3 h-3" /> handoff → {agentName(e.handoff)}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Orchestration flow */}
        <div className="xl:col-span-2 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-default)] p-6">
          <h2 className="font-black text-[var(--text-primary)] flex items-center gap-2">
            <Bot className="w-5 h-5 text-fuchsia-500" /> Flujo de orquestación
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">{agentsConfig.orchestration.orchestrator.description}</p>
          <div className="mt-5 space-y-2">
            {FLOW.map((f, i) => {
              const v = visual(f.agent);
              const Icon = v.icon;
              const active = flowStep === i + 1;
              const done = flowStep > i + 1;
              return (
                <div key={f.step}>
                  <motion.div
                    animate={active ? { scale: 1.03 } : { scale: 1 }}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-2xl border transition-colors",
                      active ? cn("bg-[var(--bg-surface)] ring-2", v.ring, "border-transparent") : "border-[var(--border-default)]",
                      done && "opacity-60"
                    )}
                  >
                    <div className={cn("w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br flex items-center justify-center", v.gradient)}>
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black uppercase tracking-widest text-[var(--text-muted)]">Paso {f.step} · {agentName(f.agent)}</div>
                      <div className="text-sm font-bold text-[var(--text-primary)]">{f.action}</div>
                    </div>
                    {done && <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />}
                    {active && <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 animate-ping shrink-0" />}
                  </motion.div>
                  {f.handoffTo && (
                    <div className="flex justify-center py-0.5">
                      <div className={cn("w-0.5 h-4 rounded-full transition-colors", done || active ? "bg-fuchsia-500" : "bg-[var(--border-strong)]")} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-default)]">
              <div className="text-[9px] uppercase tracking-widest font-black text-[var(--text-muted)]">Human in the loop</div>
              <div className="text-xs font-bold text-[var(--text-primary)] mt-1">
                Aprobación para: {agentsConfig.orchestration.humanInTheLoop.requireApprovalFor.join(", ")}
              </div>
            </div>
            <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-default)]">
              <div className="text-[9px] uppercase tracking-widest font-black text-[var(--text-muted)]">Guardrails</div>
              <div className="text-xs font-bold text-[var(--text-primary)] mt-1">
                Horario {agentsConfig.guardrails.horarioPermitido} · máx {agentsConfig.guardrails.maxMensajesPorPacientePorDia} msj/día
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
