"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { getViewContext } from "@/lib/ai/routeContext";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X, Send, Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { AIAvatar, TypingDots } from "@/components/ai/fx";

type Action = { label: string; toast: string };
type Canned = { keywords: string[]; steps: string[]; answer: string; actions?: Action[] };

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  actions?: Action[];
}

const SUGGESTIONS = [
  "¿Qué pacientes tienen mayor probabilidad de agendar?",
  "Resume la agenda de hoy",
  "Redacta un recordatorio para pacientes inactivos",
  "¿Cómo van los ingresos del mes?",
  "¿Qué tratamientos debo promocionar?",
];

const WELCOME =
  "¡Hola! Soy **Ravyn Copilot**, tu asistente con 4 agentes especializados (Analista, Ventas, Agenda y Seguimiento).\n\nPuedo analizar tu clínica, redactar mensajes y sugerir acciones. ¿Por dónde empezamos?";

const CANNED: Canned[] = [
  {
    keywords: ["probabilidad", "agendar", "agenden"],
    steps: [
      "🔍 Agente Analista consultando historial…",
      "🧠 Agente Ventas calculando probabilidades…",
      "✅ Respuesta generada",
    ],
    answer:
      "Analicé 248 pacientes y estos son los **5 con mayor probabilidad de agendar** esta semana:\n- **María Fernanda Ruiz** — 92%. Presupuesto de ortodoncia por $18,500 MXN pendiente\n- **Carlos Hernández López** — 87%. Limpieza semestral vencida hace 2 semanas\n- **Daniela Ortega** — 81%. Abrió 3 veces su presupuesto de blanqueamiento\n- **Jorge Alberto Sánchez** — 76%. Cancelación reciente, quiere reprogramar\n- **Lucía Mendoza** — 71%. Historial de puntualidad excelente\n\nContactarlos hoy podría generar hasta **$41,200 MXN** en ingresos.",
    actions: [
      { label: "Agendar seguimiento", toast: "✨ Acción enviada al Agente de Seguimiento" },
      { label: "Enviar WhatsApp", toast: "✨ Mensajes en cola en el Agente de Comunicación" },
    ],
  },
  {
    keywords: ["agenda", "hoy", "citas"],
    steps: [
      "📅 Agente de Agenda revisando citas del día…",
      "🔍 Agente Analista detectando huecos…",
      "✅ Respuesta generada",
    ],
    answer:
      "**Resumen de hoy** — 9 citas programadas:\n- **09:00** Ana Paola Vargas — Limpieza dental\n- **10:30** Roberto Díaz — Endodoncia (2ª sesión)\n- **12:00** Sofía Castillo — Valoración de ortodoncia\n- **16:00** Miguel Ángel Torres — Resina\n- **17:30** Valeria Navarro — Blanqueamiento\n\nTienes **2 huecos libres** (13:00 y 15:00) y **1 paciente con riesgo de inasistencia** (Roberto Díaz, 38%). Recomiendo confirmar por WhatsApp.",
    actions: [{ label: "Confirmar citas", toast: "✨ Acción enviada al Agente de Agenda" }],
  },
  {
    keywords: ["recordatorio", "inactivos", "inactivo", "mensaje"],
    steps: [
      "🔍 Agente Analista identificando pacientes inactivos…",
      "✍️ Agente de Comunicación redactando mensaje…",
      "✅ Respuesta generada",
    ],
    answer:
      "Encontré **37 pacientes inactivos** (más de 6 meses sin visita). Aquí tienes un borrador:\n\n*\"Hola [Nombre], te extrañamos en tu clínica dental. Ya pasaron más de 6 meses desde tu última revisión. Esta semana tenemos **limpieza dental con 20% de descuento** ($560 MXN en lugar de $700). ¿Te agendo un horario? Responde a este mensaje 🦷\"*\n\nTasa de respuesta estimada: **24%** (≈9 citas, $6,300 MXN).",
    actions: [
      { label: "Generar campaña", toast: "✨ Acción enviada al Agente de Campañas" },
      { label: "Programar envío", toast: "✨ Envío programado para mañana 10:00 am" },
    ],
  },
  {
    keywords: ["ingreso", "ingresos", "ventas", "dinero", "facturación", "mes"],
    steps: [
      "💰 Agente Financiero consolidando pagos…",
      "🧠 Agente Ventas comparando con mes anterior…",
      "✅ Respuesta generada",
    ],
    answer:
      "**Ingresos del mes: $184,350 MXN** (+12.4% vs. mes anterior).\n- **Ortodoncia:** $68,200 MXN (37%)\n- **Endodoncia:** $41,500 MXN (23%)\n- **Limpiezas y prevención:** $32,650 MXN (18%)\n- **Estética dental:** $42,000 MXN (22%)\n\nVas al **86% de tu meta** de $214,000 MXN. Hay **$29,650 MXN** en presupuestos pendientes que podrían cerrar la brecha.",
    actions: [{ label: "Ver reporte", toast: "✨ Reporte financiero enviado al Agente de Reportes" }],
  },
  {
    keywords: ["tratamiento", "tratamientos", "promocionar", "promoción", "campaña"],
    steps: [
      "🔍 Agente Analista evaluando demanda por tratamiento…",
      "🧠 Agente Ventas estimando margen y conversión…",
      "✅ Respuesta generada",
    ],
    answer:
      "Los **3 tratamientos con mejor oportunidad** este mes:\n- **Blanqueamiento dental** — margen 68%, demanda +31%. Ticket promedio $3,800 MXN\n- **Alineadores invisibles** — 14 pacientes con interés registrado. Potencial: $150,000 MXN\n- **Limpieza + fluorización infantil** — temporada de regreso a clases, 22 familias elegibles\n\nSugiero una campaña de **2 semanas** combinando WhatsApp y correo.",
    actions: [{ label: "Generar campaña", toast: "✨ Acción enviada al Agente de Campañas" }],
  },
];

const FALLBACK: Canned = {
  keywords: [],
  steps: [
    "🔍 Agente Analista consultando historial…",
    "🧠 Agente Ventas procesando contexto…",
    "✅ Respuesta generada",
  ],
  answer:
    "Revisé los datos de tu clínica y esto es lo más relevante:\n- **248 pacientes activos**, 37 inactivos con potencial de reactivación\n- **Tasa de asistencia:** 91% (+3 pts este mes)\n- **Presupuestos pendientes:** 12 por $96,400 MXN\n\nPuedo profundizar en agenda, ingresos, campañas o seguimiento de pacientes. ¿Qué te gustaría ver?",
  actions: [{ label: "Ver reporte", toast: "✨ Acción enviada al Agente de Reportes" }],
};

function findResponse(input: string): Canned {
  const q = input.toLowerCase();
  return CANNED.find((c) => c.keywords.some((k) => q.includes(k))) ?? FALLBACK;
}

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-semibold text-[var(--text-primary)]">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

function RichText({ text, cursor }: { text: string; cursor?: boolean }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const last = i === lines.length - 1;
        const cur = cursor && last ? (
          <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-[var(--text-primary)]" />
        ) : null;
        if (line.startsWith("- ")) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--text-muted)]" />
              <span>
                {renderInline(line.slice(2))}
                {cur}
              </span>
            </div>
          );
        }
        if (line.trim() === "") return <div key={i} className="h-1" />;
        return (
          <p key={i}>
            {renderInline(line)}
            {cur}
          </p>
        );
      })}
    </div>
  );
}

export function AICopilot() {
  const pathname = usePathname();
  const viewCtx = getViewContext(pathname);
  const [hasNews, setHasNews] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    { id: 0, role: "assistant", text: WELCOME },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [stepsDone, setStepsDone] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const idRef = useRef(1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Contextual greeting per view
  useEffect(() => {
    const ctx = getViewContext(pathname);
    setMessages((prev) =>
      prev.length <= 1
        ? [{ id: 0, role: "assistant", text: ctx ? ctx.greeting + "\n\n¿Quieres que profundice o que ejecute alguna acción?" : WELCOME }]
        : ctx
          ? [...prev, { id: Date.now(), role: "assistant" as const, text: "📍 " + ctx.greeting }]
          : prev
    );
    if (ctx) setHasNews(true);
  }, [pathname]);

  useEffect(() => {
    if (open) setHasNews(false);
  }, [open]);

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, steps, typing, open]);

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setBusy(true);
      setInput("");
      setMessages((m) => [...m, { id: idRef.current++, role: "user", text }]);
      const res = findResponse(text);
      setSteps([]);
      setStepsDone(false);

      res.steps.forEach((s, i) => {
        timers.current.push(setTimeout(() => setSteps((p) => [...p, s]), 500 * (i + 1)));
      });

      timers.current.push(
        setTimeout(() => {
          setStepsDone(true);
          let n = 0;
          const full = res.answer;
          const tick = () => {
            n += 1;
            setTyping(full.slice(0, n));
            if (n < full.length) {
              timers.current.push(setTimeout(tick, 12));
            } else {
              setMessages((m) => [
                ...m,
                { id: idRef.current++, role: "assistant", text: full, actions: res.actions },
              ]);
              setTyping(null);
              setSteps([]);
              setBusy(false);
            }
          };
          tick();
        }, 500 * res.steps.length + 300)
      );
    },
    [busy]
  );

  const showThinking = busy && typing === null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-x-0 bottom-0 z-50 flex h-[100dvh] origin-bottom-right flex-col overflow-hidden border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-6 sm:h-[600px] sm:max-h-[calc(100vh-7rem)] sm:w-[400px] sm:rounded-3xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-default)] px-4 py-3">
              <AIAvatar size={32} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">Ravyn Copilot</p>
                <p className="flex h-4 items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  {busy ? (
                    <>
                      <TypingDots className="text-[var(--text-secondary)]" />
                      {typing !== null ? "Escribiendo" : "Consultando agentes"}
                    </>
                  ) : (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      4 agentes disponibles
                    </>
                  )}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Cerrar"
                className="rounded-full p-2 text-[var(--text-muted)] transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}
                >
                  <div className={cn("flex max-w-[92%] items-start gap-2.5", m.role === "user" && "justify-end")}>
                    {m.role === "assistant" && <AIAvatar size={22} className="mt-1 rounded-md" />}
                    <div
                      className={cn(
                        m.role === "user"
                          ? "rounded-2xl rounded-br-md bg-[var(--text-primary)] px-3.5 py-2 text-sm text-[var(--bg-surface)]"
                          : "min-w-0 pt-0.5 text-[var(--text-secondary)]"
                      )}
                    >
                      {m.role === "user" ? m.text : <RichText text={m.text} />}
                    </div>
                  </div>
                  {m.actions && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 pl-8">
                      {m.actions.map((a) => (
                        <button
                          key={a.label}
                          onClick={() => toast.success(a.toast)}
                          className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-card-hover)] active:scale-[0.98]"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              ))}

              {messages.length === 1 && !busy && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {(viewCtx?.suggestions ?? SUGGESTIONS).map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {showThinking && (
                <div className="flex items-start gap-2.5">
                <AIAvatar size={22} className="mt-1 rounded-md" />
                <div className="relative w-[78%] overflow-hidden space-y-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-3">
                  {steps.length === 0 && (
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <TypingDots /> Consultando agentes
                    </div>
                  )}
                  {steps.map((s, i) => {
                    const done = i < steps.length - 1 || stepsDone;
                    return (
                      <motion.div
                        key={s}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"
                      >
                        {done ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Loader2 className="h-3 w-3 animate-spin text-[var(--text-muted)]" />
                        )}
                        {s}
                      </motion.div>
                    );
                  })}
                  <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border-default)]">
                    <motion.div
                      className="h-full bg-[var(--text-primary)]"
                      initial={{ width: "0%" }}
                      animate={{ width: stepsDone ? "100%" : `${Math.min(90, steps.length * 30)}%` }}
                      transition={{ duration: 0.4, ease: "easeOut" }}
                    />
                  </div>
                </div>
                </div>
              )}

              {typing !== null && (
                <div className="flex max-w-[92%] items-start gap-2.5">
                  <AIAvatar size={22} className="mt-1 rounded-md" />
                  <div className="min-w-0 pt-0.5 text-[var(--text-secondary)]">
                    <RichText text={typing} cursor />
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border-default)] p-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] py-1 pl-3.5 pr-1 transition focus-within:border-[var(--border-strong)] focus-within:ring-4 focus-within:ring-[var(--border-default)]"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Pregúntale a tus agentes…"
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="submit"
                  disabled={busy || !input.trim()}
                  aria-label="Enviar"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] transition active:scale-95 disabled:opacity-30"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
              <p className="mt-2 text-center text-[10px] text-[var(--text-muted)]">
                Ravyn AI puede cometer errores. Verifica la información importante.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={cn("group fixed bottom-6 right-6 z-50", open && "hidden sm:block")}>
        <span className="pointer-events-none absolute right-14 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] opacity-0 shadow-lg transition group-hover:opacity-100">
          Copiloto Ravyn AI
        </span>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label="Copiloto Ravyn AI"
          className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A] text-white shadow-lg shadow-black/20 ring-1 ring-inset ring-white/10 transition hover:-translate-y-0.5 hover:shadow-xl active:scale-95 dark:bg-white dark:text-[#0F172A]"
        >
          {open ? <X className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
          {!open && hasNews && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white ring-2 ring-[var(--bg-surface)]">1</span>
          )}
        </button>
        {!open && hasNews && viewCtx && (
          <button
            onClick={() => setOpen(true)}
            className="absolute bottom-14 right-0 w-64 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-left text-xs text-[var(--text-primary)] shadow-xl animate-in fade-in"
          >
            <span className="block text-[11px] font-medium text-[var(--text-muted)]">{viewCtx.agentName}</span>
            {viewCtx.status[1]}
          </button>
        )}
      </div>
    </>
  );
}
