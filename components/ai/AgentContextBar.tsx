"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Cpu, Zap } from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/components/crm/TenantProvider";
import { getViewContext } from "@/lib/ai/routeContext";

// Mínimo entre avisos de agentes (compartido entre pestañas): evita saturar la pantalla en la demo.
const TOAST_MIN_GAP_MS = 50_000;
let lastAgentToastAt = 0;

export function AgentContextBar() {
  const pathname = usePathname();
  const { labels } = useTenant();
  const ctx = useMemo(() => getViewContext(pathname, labels), [pathname, labels]);
  const [idx, setIdx] = useState(0);
  const [running, setRunning] = useState<string | null>(null);

  // Líneas de estado rotativas.
  useEffect(() => {
    setIdx(0);
    if (!ctx) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % ctx.status.length), 3200);
    return () => clearInterval(t);
  }, [ctx]);

  // Avisos esporádicos de los agentes: nunca al cargar y no más de uno cada ~50 s.
  useEffect(() => {
    if (!ctx) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (delay: number) => {
      timer = setTimeout(() => {
        if (!alive) return;
        if (Date.now() - lastAgentToastAt < TOAST_MIN_GAP_MS) {
          schedule(TOAST_MIN_GAP_MS - (Date.now() - lastAgentToastAt) + 1000);
          return;
        }
        lastAgentToastAt = Date.now();
        const msg = ctx.toasts[Math.floor(Math.random() * ctx.toasts.length)];
        toast(msg, {
          icon: "🤖",
          description: `${ctx.viewLabel} · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`,
        });
        schedule(TOAST_MIN_GAP_MS + Math.random() * 15_000);
      }, delay);
    };
    schedule(20_000 + Math.random() * 10_000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ctx]);

  if (!ctx) return null;

  const runAction = (label: string, msg: string) => {
    setRunning(label);
    setTimeout(() => {
      setRunning(null);
      toast.success(msg);
    }, 1100);
  };

  return (
    <motion.div
      key={ctx.route}
      data-testid="agent-context-bar"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative mb-6 overflow-hidden rounded-2xl border border-violet-500/20 bg-gradient-to-r from-violet-500/10 via-sky-500/10 to-transparent px-4 py-3"
    >
      <motion.div
        className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent"
        animate={{ x: ["-100%", "400%"] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: "linear" }}
      />
      <div className="relative flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-500 shadow-lg shadow-violet-500/20">
            <Sparkles className="h-4 w-4 text-white" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400 ring-2 ring-[var(--bg-surface)]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest">
              <span className="text-violet-500">Agente {ctx.agentName}</span>
              <span className="text-[var(--text-muted)]">trabajando en {ctx.viewLabel}</span>
              <span className="hidden items-center gap-1 font-mono normal-case tracking-normal text-[var(--text-muted)] sm:flex">
                <Cpu className="h-3 w-3" /> {ctx.model}
              </span>
            </div>
            <div className="h-5 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={idx}
                  initial={{ y: 12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -12, opacity: 0 }}
                  className="truncate text-sm font-semibold text-[var(--text-primary)]"
                >
                  {ctx.status[idx % ctx.status.length]}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {ctx.actions.map((a) => (
            <button
              key={a.label}
              disabled={running !== null}
              onClick={() => runAction(a.label, a.toast)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-[11px] font-bold text-[var(--text-primary)] transition hover:border-violet-500 hover:text-violet-500 disabled:opacity-60"
            >
              <Zap className={running === a.label ? "h-3 w-3 animate-spin" : "h-3 w-3"} />
              {running === a.label ? "Procesando…" : a.label}
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
