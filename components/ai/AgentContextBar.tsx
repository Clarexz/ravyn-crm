"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, Zap } from "lucide-react";
import { toast } from "sonner";
import { getViewContext } from "@/lib/ai/routeContext";
import { ActivityLine, AIAvatar, TypingDots } from "@/components/ai/fx";
import { askCopilot } from "@/lib/ai/copilotBus";

export function AgentContextBar() {
  const pathname = usePathname();
  const ctx = getViewContext(pathname);
  const [idx, setIdx] = useState(0);
  const [running, setRunning] = useState<string | null>(null);

  // Rotate status lines
  useEffect(() => {
    setIdx(0);
    if (!ctx) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % ctx.status.length), 3200);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Sporadic agent toasts related to the current view
  useEffect(() => {
    if (!ctx) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (first: boolean) => {
      timer = setTimeout(() => {
        if (!alive) return;
        const msg = ctx.toasts[Math.floor(Math.random() * ctx.toasts.length)];
        toast(msg, {
          icon: "🤖",
          description: `${ctx.viewLabel} · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`,
        });
        schedule(false);
      }, first ? 6000 : 18000 + Math.random() * 12000);
    };
    schedule(true);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (!ctx) return null;

  const runAction = (label: string, msg: string, prompt?: string) => {
    if (prompt) {
      askCopilot(prompt);
      return;
    }
    setRunning(label);
    setTimeout(() => {
      setRunning(null);
      toast.success(msg);
    }, 1100);
  };

  return (
    <motion.div
      key={ctx.route}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative mb-6 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-3"
    >
      <ActivityLine active={running !== null} className="absolute inset-x-0 top-0 text-[var(--text-primary)]" />
      <div className="relative flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="relative shrink-0">
            <AIAvatar size={32} />
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-card)]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-[var(--text-primary)]">{ctx.agentName}</span>
              <span className="flex items-center gap-1.5 text-[var(--text-muted)]">trabajando en {ctx.viewLabel} <TypingDots /></span>
              <span className="hidden sm:flex items-center gap-1 text-[var(--text-muted)] font-mono normal-case tracking-normal">
                <Cpu className="w-3 h-3" /> {ctx.model}
              </span>
            </div>
            <div className="h-5 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={idx}
                  initial={{ y: 12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -12, opacity: 0 }}
                  className="text-[13px] text-[var(--text-secondary)] truncate"
                >
                  {ctx.status[idx % ctx.status.length]}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {ctx.actions.map((a) => (
            <button
              key={a.label}
              disabled={running !== null}
              onClick={() => runAction(a.label, a.toast, a.prompt)}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition disabled:opacity-60"
            >
              <Zap className={running === a.label ? "w-3 h-3 animate-spin" : "w-3 h-3"} />
              {running === a.label ? "Procesando…" : a.label}
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
