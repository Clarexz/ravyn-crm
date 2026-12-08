"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot,
  TrendingUp,
  Headphones,
  LineChart,
  BellRing,
  Activity,
  ArrowRight,
  FileJson,
  Pause,
  Play,
  ShieldCheck,
  Clock,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import agentsConfig from "@/agents.config.json";
import { ActivityLine, AgentNetwork, AnimatedNumber, TypingDots } from "@/components/ai/fx";
import { askCopilot } from "@/lib/ai/copilotBus";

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

interface Visual { icon: React.ElementType; text: string; tint: string; border: string; bar: string; hex: string; onDark: string }
const VISUALS: Record<string, Visual> = {
  ventas: { icon: TrendingUp, text: "text-emerald-600 dark:text-emerald-400", tint: "bg-emerald-500/10", border: "border-emerald-500/40", bar: "bg-emerald-500", hex: "#34d399", onDark: "text-emerald-400" },
  soporte: { icon: Headphones, text: "text-sky-600 dark:text-sky-400", tint: "bg-sky-500/10", border: "border-sky-500/40", bar: "bg-sky-500", hex: "#38bdf8", onDark: "text-sky-400" },
  analista: { icon: LineChart, text: "text-violet-600 dark:text-violet-400", tint: "bg-violet-500/10", border: "border-violet-500/40", bar: "bg-violet-500", hex: "#a78bfa", onDark: "text-violet-400" },
  seguimiento: { icon: BellRing, text: "text-amber-600 dark:text-amber-400", tint: "bg-amber-500/10", border: "border-amber-500/40", bar: "bg-amber-500", hex: "#fbbf24", onDark: "text-amber-400" },
};
const visual = (id: string): Visual =>
  VISUALS[id] ?? { icon: Bot, text: "text-slate-500", tint: "bg-slate-500/10", border: "border-slate-500/40", bar: "bg-slate-500", hex: "#94a3b8", onDark: "text-slate-400" };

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
  const [enabled, setEnabled] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(AGENTS.map((a) => [a.id, a.enabled]))
  );
  const [running, setRunning] = useState(true);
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
    setEnabled((e) => {
      const next = { ...e, [id]: !e[id] };
      toast(next[id] ? `✅ ${agentName(id)} activado` : `⏸️ ${agentName(id)} en pausa`, {
        description: "Cambio aplicado al orquestador en tiempo real",
      });
      return next;
    });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#0B1220] text-white"
      >
        <div className="ai-dot-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <div className="relative grid grid-cols-1 xl:grid-cols-5">
          <div className="xl:col-span-3 p-8">
            <div className="flex items-center gap-2 text-xs font-medium text-white/50">
              <span className={cn("h-1.5 w-1.5 rounded-full", running ? "bg-emerald-400" : "bg-white/30")} />
              {running ? "Orquestador en línea" : "Orquestador en pausa"}
              <span className="text-white/20">/</span>
              <span className="font-mono text-white/40">{agentsConfig.orchestration.orchestrator.strategy}</span>
            </div>
            <h1 className="mt-4 text-3xl md:text-4xl font-semibold tracking-[-0.03em]">Centro de Agentes</h1>
            <p className="mt-2 text-white/55 max-w-md text-sm leading-relaxed">
              {activeIds.length} de {AGENTS.length} agentes autónomos trabajando para tu clínica, configurados desde{" "}
              <code className="font-mono text-[12px] text-white/80">agents.config.json</code> v{agentsConfig.version}.
            </p>
            <div className="mt-8 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 max-w-lg">
              {[
                { label: "Tareas hoy", value: total, decimals: 0, suffix: "", icon: CheckCircle2 },
                { label: "Horas ahorradas", value: total * 0.07, decimals: 1, suffix: "", icon: Clock },
                { label: "Precisión", value: 97.4, decimals: 1, suffix: "%", icon: ShieldCheck },
              ].map((k) => (
                <div key={k.label} className="py-4 px-4 first:pl-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-white/45">
                    <k.icon className="w-3.5 h-3.5" /> {k.label}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight">
                    <AnimatedNumber value={k.value} decimals={k.decimals} suffix={k.suffix} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap gap-2">
              <button
                onClick={() => setRunning((r) => !r)}
                className="flex items-center gap-2 h-9 px-4 rounded-lg bg-white text-[#0B1220] text-[13px] font-medium hover:bg-white/90 active:scale-[0.98] transition"
              >
                {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {running ? "Pausar orquestación" : "Reanudar orquestación"}
              </button>
              <button
                onClick={() => setShowJson((s) => !s)}
                className="flex items-center gap-2 h-9 px-4 rounded-lg border border-white/15 text-[13px] font-medium text-white/80 hover:bg-white/5 hover:text-white active:scale-[0.98] transition"
              >
                <FileJson className="w-3.5 h-3.5" /> {showJson ? "Ocultar" : "Ver"} configuración
              </button>
              <button
                onClick={() => askCopilot("Resumen de lo que hicieron los agentes hoy", { stats })}
                className="flex items-center gap-2 h-9 px-4 rounded-lg border border-white/15 text-[13px] font-medium text-white/80 hover:bg-white/5 hover:text-white active:scale-[0.98] transition"
              >
                <Sparkles className="w-3.5 h-3.5" /> Resumen de hoy
              </button>
            </div>
          </div>
          <div className="xl:col-span-2 border-t xl:border-t-0 xl:border-l border-white/10 p-6">
            <div className="flex items-center justify-between text-[11px] font-medium text-white/40">
              <span>Enrutamiento en vivo</span>
              <span className="font-mono">{busy && running ? `→ ${agentName(busy)}` : "en espera"}</span>
            </div>
            <AgentNetwork
              nodes={AGENTS.map((a) => {
                const v = visual(a.id);
                return { id: a.id, label: a.name.replace(/^Agente (de )?/i, ""), icon: v.icon, color: v.onDark, hex: v.hex, enabled: enabled[a.id] };
              })}
              busy={busy}
              running={running}
            />
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {showJson && (
          <motion.pre
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-auto max-h-[420px] rounded-2xl bg-[#0B1220] text-slate-300 text-xs leading-relaxed p-6 border border-[var(--border-default)] font-mono"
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
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i, duration: 0.35, ease: "easeOut" }}
              className={cn(
                "relative overflow-hidden rounded-2xl p-5 bg-[var(--bg-card)] border transition-[border-color,opacity] duration-300",
                isBusy ? v.border : "border-[var(--border-default)] hover:border-[var(--border-strong)]",
                !on && "opacity-50"
              )}
            >
              <ActivityLine active={isBusy} className={cn("absolute inset-x-0 top-0", v.text)} />
              <div className="flex items-start justify-between">
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", v.tint, v.text)}>
                  <Icon className="w-5 h-5" />
                </div>
                <button
                  onClick={() => toggleAgent(a.id)}
                  className={cn(
                    "w-9 h-5 rounded-full relative transition-colors",
                    on ? "bg-[var(--text-primary)]" : "bg-[var(--border-strong)]"
                  )}
                  aria-label="Activar agente"
                >
                  <span className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-[var(--bg-surface)] shadow-sm transition-all", on ? "left-[18px]" : "left-0.5")} />
                </button>
              </div>
              <h3 className="mt-4 font-semibold tracking-tight text-[var(--text-primary)]">{a.name}</h3>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <span className="font-mono text-[var(--text-muted)]">{a.model}</span>
                <span className={cn("ml-auto flex items-center gap-1.5 font-medium", !on ? "text-[var(--text-muted)]" : isBusy ? v.text : "text-[var(--text-secondary)]")}>
                  {!on ? (
                    "En pausa"
                  ) : isBusy ? (
                    <>Trabajando <TypingDots /></>
                  ) : (
                    <><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Listo</>
                  )}
                </span>
              </div>
              <p className="mt-3 text-[13px] text-[var(--text-secondary)] leading-relaxed line-clamp-3">{a.role}</p>
              <div className="mt-4 flex flex-wrap gap-1">
                {a.tools.map((t) => (
                  <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-secondary)] font-mono">
                    {t}
                  </span>
                ))}
              </div>
              <div className="mt-5 pt-4 border-t border-[var(--border-default)] flex items-end justify-between">
                <div>
                  <div className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]"><AnimatedNumber value={stats[a.id] ?? 0} /></div>
                  <div className="text-[11px] text-[var(--text-muted)]">Tareas completadas</div>
                  <button
                    onClick={() => askCopilot(`Resumen del ${a.name}`, { agentId: a.id, stats })}
                    className="mt-2 flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                  >
                    <Sparkles className="w-3 h-3" /> Ver resumen
                  </button>
                </div>
                <div className="flex items-end gap-[3px] h-7">
                  {[5, 8, 4, 9, 6, 10, 7].map((h, k) => (
                    <motion.span
                      key={k}
                      animate={{ height: isBusy ? [`${h * 9}%`, `${Math.min(100, h * 9 + 25)}%`, `${h * 9}%`] : `${h * 9}%` }}
                      transition={{ duration: 0.9, repeat: isBusy ? Infinity : 0, delay: k * 0.06, ease: "easeInOut" }}
                      className={cn("w-1 rounded-full", k === 6 ? v.bar : "bg-[var(--border-strong)]")}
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
        <div className="xl:col-span-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-default)] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--text-muted)]" /> Actividad en tiempo real
            </h2>
            <span className={cn("text-xs font-medium flex items-center gap-1.5", running ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]")}>
              <span className={cn("w-1.5 h-1.5 rounded-full", running ? "bg-emerald-500" : "bg-[var(--text-muted)]")} />
              {running ? "En vivo" : "Pausado"}
            </span>
          </div>
          <div className="h-7 mb-1 flex items-center text-xs text-[var(--text-muted)]">
            <AnimatePresence mode="wait">
              {busy && running && (
                <motion.div
                  key={busy}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center gap-2"
                >
                  <TypingDots className={visual(busy).text} />
                  <span><span className="font-medium text-[var(--text-secondary)]">{agentName(busy)}</span> está procesando una tarea</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="divide-y divide-[var(--border-default)] max-h-[440px] overflow-y-auto no-scrollbar pr-1">
            <AnimatePresence initial={false}>
              {log.map((e) => {
                const v = visual(e.agent);
                const Icon = v.icon;
                return (
                  <motion.div
                    key={e.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="flex items-start gap-3 py-3"
                  >
                    <div className={cn("w-7 h-7 shrink-0 rounded-lg flex items-center justify-center", v.tint, v.text)}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-medium text-[var(--text-primary)]">{agentName(e.agent)}</span>
                        <span className="text-[var(--text-muted)] font-mono ml-auto">{e.time}</span>
                      </div>
                      <p className="text-[13px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">{e.text}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] text-[var(--text-muted)] font-mono">
                        <span>{e.tokens} tokens</span>
                        <span>{(e.ms / 1000).toFixed(2)}s</span>
                        {e.handoff && (
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[var(--border-default)] text-[var(--text-secondary)]">
                            <ArrowRight className="w-3 h-3" /> {agentName(e.handoff)}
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
        <div className="xl:col-span-2 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-default)] p-6">
          <h2 className="font-semibold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <Bot className="w-4 h-4 text-[var(--text-muted)]" /> Flujo de orquestación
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
                  <div
                    className={cn(
                      "relative overflow-hidden flex items-center gap-3 p-3 rounded-xl border transition-colors duration-300",
                      active ? cn("bg-[var(--bg-surface)]", v.border) : "border-[var(--border-default)]",
                      done && "opacity-60"
                    )}
                  >
                    <ActivityLine active={active} className={cn("absolute inset-x-0 bottom-0", v.text)} />
                    <div className={cn("w-8 h-8 shrink-0 rounded-lg flex items-center justify-center", v.tint, v.text)}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-[var(--text-muted)]">Paso {f.step} · {agentName(f.agent)}</div>
                      <div className="text-[13px] font-medium text-[var(--text-primary)]">{f.action}</div>
                    </div>
                    {done && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                    {active && <TypingDots className={cn("shrink-0", v.text)} />}
                  </div>
                  {f.handoffTo && (
                    <div className="flex justify-center py-0.5">
                      <div className={cn("w-px h-3 transition-colors duration-300", done || active ? "bg-[var(--text-secondary)]" : "bg-[var(--border-strong)]")} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl p-4 bg-[var(--bg-surface)] border border-[var(--border-default)]">
              <div className="text-[11px] text-[var(--text-muted)]">Human in the loop</div>
              <div className="text-xs font-medium text-[var(--text-primary)] mt-1">
                Aprobación para: {agentsConfig.orchestration.humanInTheLoop.requireApprovalFor.join(", ")}
              </div>
            </div>
            <div className="rounded-xl p-4 bg-[var(--bg-surface)] border border-[var(--border-default)]">
              <div className="text-[11px] text-[var(--text-muted)]">Guardrails</div>
              <div className="text-xs font-medium text-[var(--text-primary)] mt-1">
                Horario {agentsConfig.guardrails.horarioPermitido} · máx {agentsConfig.guardrails.maxMensajesPorPacientePorDia} msj/día
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
