"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X, Send, Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/components/crm/TenantProvider";
import { getViewContext } from "@/lib/ai/routeContext";
import type { Labels } from "@/lib/industry/packs";
import { cn } from "@/lib/utils";

type Action = { label: string; toast: string };
type Canned = { keywords: string[]; steps: string[]; answer: string; actions?: Action[] };

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  actions?: Action[];
}

const WELCOME =
  "¡Hola! Soy **Ravyn Copilot**, tu asistente con los agentes **Orquestador, Recepcionista, Ventas, Agenda, Seguimiento y Analista**.\n\nPuedo analizar tu negocio, redactar mensajes y sugerir acciones. ¿Por dónde empezamos?";

// Respuestas simuladas y preprogramadas (modo demo). Usan el vocabulario de la industria activa.
function buildCanned(labels: Labels): { canned: Canned[]; fallback: Canned } {
  const lc = (s: string) => s.toLowerCase();
  const contacts = lc(labels.contact.plural);
  const budgets = lc(labels.budget.plural);
  const items = lc(labels.item.plural);
  const canned: Canned[] = [
    {
      keywords: ["probabilidad", "agendar", "agenden"],
      steps: ["🔍 Analista consultando el historial…", "🧠 Ventas calculando probabilidades…", "✅ Respuesta generada"],
      answer: `Analicé tus ${contacts} y estos son los **3 grupos con mayor probabilidad de agendar** esta semana:\n- **Con ${lc(labels.budget.singular)} abierto** — 92%. Ya revisaron la propuesta 3 veces\n- **Visita vencida hace 2 semanas** — 87%. Responden rápido por WhatsApp\n- **Cancelaron recientemente** — 76%. Quieren reprogramar\n\nContactarlos hoy podría generar hasta **$41,200 MXN** en ingresos.`,
      actions: [{ label: "Preparar seguimiento", toast: "✨ Seguimiento preparó los mensajes (pendiente de tu aprobación)" }],
    },
    {
      keywords: ["recordatorio", "inactivos", "inactivo", "mensaje"],
      steps: ["🔍 Analista identificando inactivos…", "✍️ Seguimiento redactando el mensaje…", "✅ Respuesta generada"],
      answer: `Encontré **37 ${contacts} inactivos** (más de 6 meses sin visita). Aquí tienes un borrador:\n\n*"Hola [Nombre], te extrañamos. Ya pasó un tiempo desde tu última visita y esta semana tenemos **10% de descuento** en tus ${items} favoritos. ¿Te agendo un horario? Responde a este mensaje."*\n\nTasa de respuesta estimada: **24%** (≈9 reservas, $6,300 MXN).`,
      actions: [
        { label: "Generar campaña", toast: "✨ Seguimiento generó la campaña (pendiente de tu aprobación)" },
        { label: "Programar envío", toast: "✨ Envío programado para mañana 10:00 am" },
      ],
    },
    {
      keywords: ["ingreso", "ingresos", "ventas", "dinero", "facturación", "mes"],
      steps: ["💰 Analista consolidando pagos…", "🧠 Ventas comparando con el mes anterior…", "✅ Respuesta generada"],
      answer: `**Ingresos del mes: $184,350 MXN** (+12.4% vs. mes anterior).\n- **${labels.item.plural} principales:** $68,200 MXN (37%)\n- **Servicios recurrentes:** $41,500 MXN (23%)\n- **Otros:** $74,650 MXN (40%)\n\nVas al **86% de tu meta** de $214,000 MXN. Hay **$29,650 MXN** en ${budgets} pendientes que podrían cerrar la brecha.`,
      actions: [{ label: "Ver reportes", toast: "✨ Analista abrió el resumen financiero" }],
    },
    {
      keywords: ["tratamiento", "tratamientos", "promocionar", "promoción", "campaña", "servicio", "servicios", "propiedades"],
      steps: ["🔍 Analista evaluando la demanda…", "🧠 Ventas estimando margen y conversión…", "✅ Respuesta generada"],
      answer: `Las **3 mejores oportunidades** de ${items} este mes:\n- **El más solicitado** — margen 68%, demanda +31%\n- **El de mayor ticket** — 14 ${contacts} con interés registrado. Potencial: $150,000 MXN\n- **El de temporada** — 22 ${contacts} elegibles\n\nSugiero una campaña de **2 semanas** combinando WhatsApp y correo.`,
      actions: [{ label: "Generar campaña", toast: "✨ Ventas generó la campaña (pendiente de tu aprobación)" }],
    },
    {
      keywords: ["agenda", "hoy", "disponibilidad", "citas", "reservaciones", "visitas"],
      steps: ["🗓️ Agenda revisando la disponibilidad…", "🧠 Seguimiento detectando riesgos de inasistencia…", "✅ Respuesta generada"],
      answer: `Resumen de hoy:\n- **8 ${lc(labels.booking.plural)}** programadas, **2** con riesgo de inasistencia\n- **3 huecos libres** mañana entre 10:00 y 13:00\n- **1** reprogramación pendiente de tu aprobación\n\nPuedo contactar a los ${contacts} en lista de espera para llenar los huecos.`,
      actions: [{ label: "Llenar huecos", toast: "✨ Agenda propuso 3 contactos para los huecos (pendiente de tu aprobación)" }],
    },
  ];
  const fallback: Canned = {
    keywords: [],
    steps: ["🔍 Orquestador clasificando tu petición…", "🧠 Analista procesando el contexto…", "✅ Respuesta generada"],
    answer: `Revisé los datos de tu negocio y esto es lo más relevante:\n- **248 ${contacts}**, 37 inactivos con potencial de reactivación\n- **Tasa de asistencia:** 91% (+3 pts este mes)\n- **${labels.budget.plural} pendientes:** 12 por $96,400 MXN\n\nPuedo profundizar en agenda, ingresos, campañas o seguimiento. ¿Qué te gustaría ver?`,
    actions: [{ label: "Ver reportes", toast: "✨ Analista abrió los reportes" }],
  };
  return { canned, fallback };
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
          <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-[var(--brand-accent)]" />
        ) : null;
        if (line.startsWith("- ")) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-accent)]" />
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
  const { labels } = useTenant();
  const { canned, fallback } = useMemo(() => buildCanned(labels), [labels]);
  const viewCtx = useMemo(() => getViewContext(pathname, labels), [pathname, labels]);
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
    const ctx = viewCtx;
    setMessages((prev) =>
      prev.length <= 1
        ? [{ id: 0, role: "assistant", text: ctx ? ctx.greeting + "\n\n¿Quieres que profundice o que ejecute alguna acción?" : WELCOME }]
        : ctx
          ? [...prev, { id: Date.now(), role: "assistant" as const, text: "📍 " + ctx.greeting }]
          : prev
    );
    if (ctx) setHasNews(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const q = text.toLowerCase();
      const res = canned.find((c) => c.keywords.some((k) => q.includes(k))) ?? fallback;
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
    [busy, canned, fallback]
  );

  const showThinking = busy && typing === null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="fixed inset-x-0 bottom-0 z-50 flex h-[100dvh] origin-bottom-right flex-col overflow-hidden border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-6 sm:h-[600px] sm:max-h-[calc(100vh-7rem)] sm:w-[400px] sm:rounded-3xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-default)] bg-gradient-to-r from-violet-500/15 to-sky-500/15 px-4 py-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-sky-500 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Ravyn Copilot</p>
                <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  6 agentes en línea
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
                <div key={m.id} className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}>
                  <div
                    className={cn(
                      "max-w-[88%] rounded-3xl px-4 py-2.5",
                      m.role === "user"
                        ? "rounded-br-lg bg-gradient-to-br from-violet-500 to-sky-500 text-sm text-white"
                        : "rounded-bl-lg border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                    )}
                  >
                    {m.role === "user" ? m.text : <RichText text={m.text} />}
                  </div>
                  {m.actions && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.actions.map((a) => (
                        <button
                          key={a.label}
                          onClick={() => toast.success(a.toast)}
                          className="rounded-full border border-[var(--brand-accent)] px-3 py-1 text-xs font-medium text-[var(--brand-accent)] transition hover:bg-[var(--brand-accent)] hover:text-white"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {messages.length === 1 && !busy && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {(viewCtx?.suggestions ?? []).map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition hover:border-[var(--brand-accent)] hover:text-[var(--text-primary)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {showThinking && (
                <div className="max-w-[88%] space-y-1.5 rounded-3xl rounded-bl-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-3">
                  {steps.length === 0 && (
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-3 w-3 animate-spin" /> Orquestando agentes…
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
                          <Loader2 className="h-3 w-3 animate-spin text-[var(--brand-accent)]" />
                        )}
                        {s}
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {typing !== null && (
                <div className="max-w-[88%] rounded-3xl rounded-bl-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-2.5 text-[var(--text-secondary)]">
                  <RichText text={typing} cursor />
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border-default)] p-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
                className="flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-card)] py-1 pl-4 pr-1 focus-within:border-[var(--brand-accent)]"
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
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-sky-500 text-white transition disabled:opacity-40"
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
        <span className="pointer-events-none absolute right-16 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] opacity-0 shadow-lg transition group-hover:opacity-100">
          Copiloto Ravyn AI
        </span>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label="Copiloto Ravyn AI"
          className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-sky-500 text-white shadow-xl transition hover:scale-105"
        >
          {!open && (
            <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-violet-500/40" />
          )}
          {open ? <X className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
          {!open && hasNews && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black ring-2 ring-[var(--bg-surface)]">1</span>
          )}
        </button>
        {!open && hasNews && viewCtx && (
          <button
            onClick={() => setOpen(true)}
            className="absolute bottom-16 right-0 w-64 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-left text-xs text-[var(--text-primary)] shadow-xl animate-in fade-in"
          >
            <span className="block text-[10px] font-black uppercase tracking-widest text-violet-500">Agente {viewCtx.agentName}</span>
            {viewCtx.status[1]}
          </button>
        )}
      </div>
    </>
  );
}
