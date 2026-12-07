"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getViewContext } from "@/lib/ai/routeContext";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X, Send, Loader2, Check, CalendarPlus, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { AIAvatar, TypingDots } from "@/components/ai/fx";
import { COPILOT_ASK_EVENT, type CopilotAskDetail, type CopilotPayload } from "@/lib/ai/copilotBus";
import {
  executeBooking,
  longDate,
  respond,
  type BookingDraft,
  type CopilotAction,
  type PartialBooking,
} from "@/lib/ai/copilotBrain";

type BookingState = "pending" | "saving" | "confirmed" | "cancelled";

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  actions?: CopilotAction[];
  followUps?: string[];
  booking?: BookingDraft;
  bookingState?: BookingState;
}

const SUGGESTIONS = [
  "Agenda una limpieza para Ana López mañana a las 10",
  "Resume la agenda de hoy",
  "Explícame los KPIs",
  "¿Qué hicieron los agentes hoy?",
  "¿Qué pacientes tienen mayor probabilidad de agendar?",
];

const WELCOME =
  "¡Hola! Soy **Ravyn Copilot**, tu asistente con 4 agentes especializados (Ventas, Soporte, Analista y Seguimiento).\n\nPuedo agendar citas, explicar tus KPIs, resumir el trabajo de los agentes y redactar mensajes. ¿Por dónde empezamos?";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
        if (line.startsWith("> ")) {
          return (
            <p key={i} className="border-l-2 border-[var(--border-strong)] pl-3 text-[var(--text-primary)]">
              {renderInline(line.slice(2))}
              {cur}
            </p>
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

function BookingCard({
  draft,
  state,
  onConfirm,
  onCancel,
}: {
  draft: BookingDraft;
  state: BookingState;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const rows: [string, string][] = [
    ["Paciente", draft.patientName + (draft.isNewPatient ? " (nuevo)" : "")],
    ["Fecha", longDate(draft.date)],
    ["Hora", `${draft.time} · ${draft.duration} min`],
    ["Servicio", draft.service],
  ];
  return (
    <div className="mt-2.5 ml-8 w-[calc(100%-2rem)] max-w-[300px] overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)]">
      <div className="flex items-center gap-2 border-b border-[var(--border-default)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
        <CalendarPlus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        Nueva cita
        <span className="ml-auto text-[11px] font-normal text-[var(--text-muted)]">
          {state === "confirmed" ? "Agendada" : state === "cancelled" ? "Descartada" : "Requiere aprobación"}
        </span>
      </div>
      <dl className="space-y-1.5 px-3.5 py-3 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-3">
            <dt className="w-16 shrink-0 text-[var(--text-muted)]">{k}</dt>
            <dd className="min-w-0 font-medium first-letter:uppercase text-[var(--text-primary)]">{v}</dd>
          </div>
        ))}
      </dl>
      {draft.note && (
        <p className="flex items-start gap-1.5 px-3.5 pb-3 text-[11px] text-amber-600 dark:text-amber-400">
          <AlertCircle className="mt-px h-3 w-3 shrink-0" /> {draft.note}
        </p>
      )}
      {draft.availability === "libre" && !draft.note && state === "pending" && (
        <p className="flex items-center gap-1.5 px-3.5 pb-3 text-[11px] text-[var(--text-muted)]">
          <Check className="h-3 w-3 text-emerald-500" /> Horario disponible en la agenda
        </p>
      )}
      {(state === "pending" || state === "saving") && (
        <div className="flex gap-2 border-t border-[var(--border-default)] p-2.5">
          <button
            onClick={onConfirm}
            disabled={state === "saving"}
            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--text-primary)] text-xs font-medium text-[var(--bg-surface)] transition active:scale-[0.98] disabled:opacity-60"
          >
            {state === "saving" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
            {state === "saving" ? "Agendando…" : "Confirmar cita"}
          </button>
          <button
            onClick={onCancel}
            disabled={state === "saving"}
            className="h-8 rounded-lg border border-[var(--border-default)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-60"
          >
            Descartar
          </button>
        </div>
      )}
      {state === "confirmed" && (
        <div className="flex items-center gap-1.5 border-t border-[var(--border-default)] px-3.5 py-2.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          <Check className="h-3 w-3" /> Registrada en la agenda
        </div>
      )}
    </div>
  );
}

export function AICopilot() {
  const pathname = usePathname();
  const router = useRouter();
  const viewCtx = getViewContext(pathname);
  const [hasNews, setHasNews] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([{ id: 0, role: "assistant", text: WELCOME }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [stepsDone, setStepsDone] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const idRef = useRef(1);
  const alive = useRef(true);
  const busyRef = useRef(false);
  const queue = useRef<CopilotAskDetail[]>([]);
  const awaiting = useRef<PartialBooking | null>(null);
  const messagesRef = useRef(messages);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  messagesRef.current = messages;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Saludo contextual por vista
  useEffect(() => {
    const ctx = getViewContext(pathname);
    setMessages((prev) =>
      prev.length <= 1
        ? [{ id: 0, role: "assistant", text: ctx ? ctx.greeting + "\n\n¿Quieres que profundice o que ejecute alguna acción?" : WELCOME }]
        : ctx
          ? [...prev, { id: idRef.current++, role: "assistant" as const, text: ctx.greeting }]
          : prev
    );
    if (ctx) setHasNews(true);
  }, [pathname]);

  useEffect(() => {
    if (open) {
      setHasNews(false);
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, steps, typing, open]);

  const setBusyBoth = (v: boolean) => {
    busyRef.current = v;
    setBusy(v);
  };

  const patchMsg = (id: number, patch: Partial<Msg>) =>
    setMessages((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  /** Muestra, uno a uno, los pasos que ejecutan los agentes. */
  const showSteps = useCallback(async (stepList: string[]) => {
    setStepsDone(false);
    for (const s of stepList) {
      await sleep(420);
      if (!alive.current) return;
      setSteps((p) => [...p, s]);
    }
    await sleep(stepList.length ? 380 : 450);
    setStepsDone(true);
  }, []);

  /** Escribe la respuesta carácter por carácter y la agrega al historial. */
  const typeOut = useCallback(async (msg: Omit<Msg, "id" | "role">) => {
    const full = msg.text;
    const chunk = Math.max(1, Math.ceil(full.length / 220));
    for (let n = chunk; n < full.length; n += chunk) {
      if (!alive.current) return;
      setTyping(full.slice(0, n));
      await sleep(14);
    }
    setMessages((m) => [...m, { id: idRef.current++, role: "assistant", ...msg }]);
    setTyping(null);
    setSteps([]);
  }, []);

  const play = useCallback(
    async (stepList: string[], msg: Omit<Msg, "id" | "role">) => {
      await showSteps(stepList);
      await typeOut(msg);
    },
    [showSteps, typeOut]
  );

  const pendingBookingMsg = () =>
    [...messagesRef.current].reverse().find((m) => m.booking && m.bookingState === "pending");

  const confirmBooking = useCallback(
    async (msgId: number) => {
      const msg = messagesRef.current.find((m) => m.id === msgId);
      if (!msg?.booking || msg.bookingState !== "pending") return;
      const draft = msg.booking;
      const external = busyRef.current;
      if (!external) setBusyBoth(true);
      patchMsg(msgId, { bookingState: "saving" });
      setSteps([]);
      const result = executeBooking(draft);
      await showSteps([
        "Agente de Soporte registrando la cita",
        "Verificando que el horario siga libre",
        "Agente de Seguimiento programando recordatorio",
      ]);
      const res = await result;
      if (res.ok) {
        patchMsg(msgId, { bookingState: "confirmed" });
        await typeOut({ text: res.answer, actions: res.actions });
        toast.success("Cita agendada", {
          description: `${draft.patientName} · ${longDate(draft.date)}, ${draft.time}`,
        });
        router.refresh();
      } else {
        patchMsg(msgId, { bookingState: "pending" });
        await typeOut({ text: res.answer, actions: res.actions });
        toast.error("No se pudo agendar la cita");
      }
      if (!external) setBusyBoth(false);
    },
    [showSteps, typeOut, router]
  );

  const send = useCallback(
    async (raw: string, payload?: CopilotPayload) => {
      const text = raw.trim();
      if (!text) return;
      if (busyRef.current) {
        queue.current.push({ prompt: text, payload });
        return;
      }
      setBusyBoth(true);
      setInput("");
      setMessages((m) => [...m, { id: idRef.current++, role: "user", text }]);
      setSteps([]);
      setStepsDone(false);

      const pending = pendingBookingMsg();
      try {
        const [reply] = await Promise.all([
          respond(text, {
            pathname,
            payload,
            pendingBooking: pending?.booking ?? null,
            awaitingBooking: awaiting.current,
          }),
          sleep(250),
        ]);
        if (!alive.current) return;

        if (reply.awaiting !== undefined) awaiting.current = reply.awaiting;

        if (reply.confirmBooking && pending) {
          await confirmBooking(pending.id);
        } else if (reply.cancelBooking && pending) {
          patchMsg(pending.id, { bookingState: "cancelled" });
          await play([], { text: "Listo, descarté la propuesta. No se registró nada en la agenda." });
        } else {
          if (reply.booking && pending) patchMsg(pending.id, { bookingState: "cancelled" });
          await play(reply.steps, {
            text: reply.answer,
            actions: reply.actions,
            followUps: reply.followUps,
            booking: reply.booking,
            bookingState: reply.booking ? "pending" : undefined,
          });
        }
      } catch {
        await play([], { text: "Tuve un problema al consultar a los agentes. ¿Lo intentamos de nuevo?" });
      }
      setBusyBoth(false);
      const next = queue.current.shift();
      if (next) void send(next.prompt, next.payload);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pathname, play, confirmBooking]
  );

  // Preguntas que llegan desde otras vistas (KPIs, Centro de Agentes, barra de agente)
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    const onAsk = (e: Event) => {
      const { prompt, payload } = (e as CustomEvent<CopilotAskDetail>).detail;
      setOpen(true);
      setTimeout(() => void sendRef.current(prompt, payload), 220);
    };
    window.addEventListener(COPILOT_ASK_EVENT, onAsk);
    return () => window.removeEventListener(COPILOT_ASK_EVENT, onAsk);
  }, []);

  const runAction = (a: CopilotAction, key: string) => {
    if (a.prompt) return void send(a.prompt, a.payload);
    if (a.href) {
      router.push(a.href);
      if (window.innerWidth < 640) setOpen(false);
      return;
    }
    if (a.toast) {
      setRunningAction(key);
      setTimeout(() => {
        setRunningAction(null);
        toast.success(a.toast);
      }, 900);
    }
  };

  const discardBooking = (id: number) => {
    patchMsg(id, { bookingState: "cancelled" });
    setMessages((m) => [...m, { id: idRef.current++, role: "assistant", text: "Descarté la propuesta. Si quieres otra fecha u hora, dímelo y la ajusto." }]);
  };

  const showThinking = busy && typing === null;
  const last = messages[messages.length - 1];

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-x-0 bottom-0 z-50 flex h-[100dvh] origin-bottom-right flex-col overflow-hidden border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-6 sm:h-[620px] sm:max-h-[calc(100vh-7rem)] sm:w-[410px] sm:rounded-3xl"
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
                  {m.booking && m.bookingState && (
                    <BookingCard
                      draft={m.booking}
                      state={m.bookingState}
                      onConfirm={() => void confirmBooking(m.id)}
                      onCancel={() => discardBooking(m.id)}
                    />
                  )}
                  {m.actions && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 pl-8">
                      {m.actions.map((a) => {
                        const key = `${m.id}-${a.label}`;
                        const running = runningAction === key;
                        return (
                          <button
                            key={a.label}
                            disabled={running || (busy && !!a.prompt)}
                            onClick={() => runAction(a, key)}
                            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-card-hover)] active:scale-[0.98] disabled:opacity-60"
                          >
                            {running && <Loader2 className="h-3 w-3 animate-spin" />}
                            {running ? "Procesando…" : a.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {m === last && m.role === "assistant" && m.followUps && !busy && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 pl-8">
                      {m.followUps.map((f) => (
                        <button
                          key={f}
                          onClick={() => void send(f)}
                          className="rounded-lg px-2 py-1 text-left text-xs text-[var(--text-muted)] underline-offset-2 transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                        >
                          {f} →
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
                      onClick={() => void send(s)}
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
                  <div className="relative w-[78%] space-y-1.5 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-3">
                    {steps.length === 0 && (
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <TypingDots /> Orquestador enrutando la consulta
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
                            <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                          ) : (
                            <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[var(--text-muted)]" />
                          )}
                          {s}
                        </motion.div>
                      );
                    })}
                    <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border-default)]">
                      <motion.div
                        className="h-full bg-[var(--text-primary)]"
                        initial={{ width: "0%" }}
                        animate={{ width: stepsDone ? "100%" : `${Math.min(90, 10 + steps.length * 27)}%` }}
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
                  void send(input);
                }}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] py-1 pl-3.5 pr-1 transition focus-within:border-[var(--border-strong)] focus-within:ring-4 focus-within:ring-[var(--border-default)]"
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={awaiting.current ? "Nombre del paciente…" : "Pregúntale a tus agentes…"}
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
                Las acciones sensibles requieren tu aprobación. Verifica la información importante.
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
