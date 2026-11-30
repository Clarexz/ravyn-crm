"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Loader2, Mic, MicOff, Send, Wrench } from "lucide-react";
import { useSpeechToText } from "@/components/crm/agents/useSpeechToText";
import { useTenant } from "@/components/crm/TenantProvider";
import { ChoiceCardView } from "@/components/crm/agents/ChoiceCardView";
import { InlineApproval } from "@/components/crm/agents/InlineApproval";
import { AGENT_ICONS } from "@/components/crm/agents/agentIcons";
import type { ChatCard } from "@/lib/agents/chatCards";
import { findCatalogEntry } from "@/lib/agents/catalog";
import { notifyAgentsChanged, agentMeta } from "@/lib/agents/ui";
import { cn } from "@/lib/utils";

type ToolTrace = { name: string; ok: boolean; errorCode?: string; pending?: { actionId: string; summary: string } };
type Message =
  | { id: number; from: "user"; text: string }
  | { id: number; from: "agent"; agent: string; text: string; tools: ToolTrace[]; cards?: ChatCard[]; disabled?: boolean; error?: boolean };

export function ChatClient({ agentId }: { agentId: string }) {
  const { labels } = useTenant();
  const entry = findCatalogEntry(labels, agentId);
  if (!entry) notFound();
  const Icon = AGENT_ICONS[entry.id];
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, from: "agent", agent: entry.id, text: entry.greeting, tools: [] },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const dictationBase = useRef("");
  const dictated = useRef("");
  const sendRef = useRef<(text: string) => Promise<void>>(async () => {});
  const speech = useSpeechToText(
    (text) => {
      const base = dictationBase.current;
      dictated.current = `${base}${base && text ? " " : ""}${text}`.slice(0, 2000);
      setInput(dictated.current);
    },
    () => {
      // 3 s sin voz: se envía lo dictado; si no hubo nada, solo se detiene.
      const text = dictated.current.trim();
      if (text) void sendRef.current(text);
      else speech.abort();
    },
  );
  const toggleMic = () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    dictationBase.current = input.trim();
    dictated.current = dictationBase.current;
    speech.start();
  };

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    speech.abort();
    dictated.current = "";
    setMessages((m) => [...m, { id: idRef.current++, from: "user", text: clean }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/agents/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, agent: entry.id }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        agent?: string;
        reply?: string;
        tools?: ToolTrace[];
        cards?: ChatCard[];
        disabled?: boolean;
        error?: string;
      };
      if (!res.ok || !body.reply) {
        setMessages((m) => [
          ...m,
          { id: idRef.current++, from: "agent", agent: entry.id, text: body.error ?? "No pude procesar la peticion. Intenta de nuevo.", tools: [], error: true },
        ]);
      } else {
        setMessages((m) => [
          ...m,
          { id: idRef.current++, from: "agent", agent: body.agent ?? "orchestrator", text: body.reply!, tools: body.tools ?? [], cards: body.cards ?? [], disabled: body.disabled },
        ]);
        if ((body.tools ?? []).some((t) => t.pending)) notifyAgentsChanged();
      }
    } catch {
      setMessages((m) => [
        ...m,
        { id: idRef.current++, from: "agent", agent: entry.id, text: "Sin conexion con el servidor. Intenta de nuevo.", tools: [], error: true },
      ]);
    } finally {
      setBusy(false);
    }
  };

  sendRef.current = send;

  return (
    <div className="flex h-[calc(100dvh-20rem)] min-h-[28rem] flex-col rounded-3xl border border-[var(--border-default)] bg-[var(--bg-card)]">
      <div className="flex items-center gap-3 border-b border-[var(--border-default)] px-3 py-2.5 sm:px-4">
        <Link
          href="/agents"
          data-testid="chat-back"
          className="flex min-h-[2.75rem] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span>Volver a agentes</span>
        </Link>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${entry.color}22`, color: entry.color }}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-black text-[var(--text-primary)]">{entry.label}</h2>
          <p className="hidden truncate text-xs text-[var(--text-secondary)] sm:block">{entry.description}</p>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite" data-testid="chat-log">
        {messages.map((m) =>
          m.from === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div data-testid="chat-user" className="max-w-[85%] rounded-2xl rounded-br-md bg-[var(--brand-accent)] px-4 py-2.5 text-sm text-white">
                {m.text}
              </div>
            </div>
          ) : (
            <div key={m.id} data-testid="chat-agent" data-agent={m.agent} className="max-w-[92%] sm:max-w-[80%]">
              <div className="mb-1 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: agentMeta(m.agent).color }} />
                <span className="text-xs font-bold text-[var(--text-primary)]">{agentMeta(m.agent).label}</span>
              </div>
              <div
                className={cn(
                  "whitespace-pre-line rounded-2xl rounded-tl-md bg-[var(--bg-card-hover)] px-4 py-2.5 text-sm text-[var(--text-primary)]",
                  (m.error || m.disabled) && "border border-[var(--border-default)]",
                )}
              >
                {m.text}
              </div>
              {m.tools.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.tools.map((t, i) => (
                    <span
                      key={`${t.name}-${i}`}
                      data-testid="tool-chip"
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                    >
                      <Wrench className="h-3 w-3" aria-hidden />
                      <b className="font-mono">{t.name}</b>
                      {t.pending ? "en espera" : t.ok ? "ok" : (t.errorCode ?? "error")}
                    </span>
                  ))}
                </div>
              )}
              {m.tools
                .filter((t) => t.pending)
                .map((t) => (
                  <InlineApproval key={t.pending!.actionId} actionId={t.pending!.actionId} summary={t.pending!.summary} />
                ))}
              {(m.cards ?? []).map((c) => (
                <ChoiceCardView key={c.id} card={c} disabled={busy} onConfirm={(text) => void send(text)} />
              ))}
            </div>
          ),
        )}
        {busy && (
          <div data-testid="chat-typing" className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--brand-accent)]" />
            El agente está trabajando...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-[var(--border-default)] p-3 sm:p-4">
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          {entry.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => send(s)}
              disabled={busy}
              className="shrink-0 min-h-[2.75rem] rounded-full border border-[var(--border-default)] px-3 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)] disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <input
              data-testid="chat-input"
              value={input}
              maxLength={2000}
              onChange={(e) => setInput(e.target.value)}
              placeholder={speech.listening ? "" : `Escribe una petición para ${entry.label}...`}
              aria-label={`Mensaje para ${entry.label}`}
              className={cn(
                "w-full rounded-2xl border border-[var(--border-default)] bg-transparent px-4 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]",
                speech.listening && "border-red-500 pr-32",
              )}
            />
            {speech.listening && (
              <span
                data-testid="chat-listening"
                role="status"
                className="pointer-events-none absolute right-4 top-1/2 flex -translate-y-1/2 items-center gap-2 text-sm font-bold text-red-500"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Escuchando
              </span>
            )}
          </div>
          {speech.supported && (
            <button
              type="button"
              data-testid="chat-mic"
              onClick={toggleMic}
              disabled={busy}
              aria-pressed={speech.listening}
              aria-label={speech.listening ? "Detener dictado" : "Dictar mensaje"}
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-default)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)] disabled:opacity-50",
                speech.listening && "animate-pulse border-red-500 bg-red-500/10 text-red-500",
              )}
            >
              {speech.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="submit"
            data-testid="chat-send"
            disabled={!input.trim() || busy}
            aria-label="Enviar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-accent)] text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        {speech.error && (
          <p role="alert" className="mt-2 text-xs text-red-500">
            {speech.error}
          </p>
        )}
      </div>
    </div>
  );
}
