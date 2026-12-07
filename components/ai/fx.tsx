"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Tres puntos rebotando: indicador de "escribiendo…". */
export function TypingDots({ className, dotClassName }: { className?: string; dotClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)} aria-label="Escribiendo">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn("ai-typing-dot h-1.5 w-1.5 rounded-full bg-current", dotClassName)}
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

/** Número que cuenta suavemente hasta su valor. */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
  className,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const controls = animate(from.current, value, {
      duration: 1.2,
      ease: "easeOut",
      onUpdate: (v) => setDisplay(v),
    });
    from.current = value;
    return () => controls.stop();
  }, [value]);
  return (
    <span className={cn("tabular-nums", className)}>
      {display.toLocaleString("es-MX", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

/** Avatar del copiloto con anillo giratorio. */
export function AIOrb({ size = 36, active = false, className }: { size?: number; active?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <span
        className={cn(
          "absolute inset-0 rounded-2xl bg-[conic-gradient(from_0deg,#a855f7,#38bdf8,#34d399,#f472b6,#a855f7)] opacity-90",
          active ? "ai-spin-slow" : ""
        )}
        style={active ? { animationDuration: "2s" } : undefined}
      />
      <span className="absolute inset-[2px] rounded-[14px] bg-gradient-to-br from-violet-600 to-sky-500" />
      <Sparkles className="relative text-white" style={{ width: size * 0.45, height: size * 0.45 }} />
      {active && <span className="absolute inset-0 animate-ping rounded-2xl bg-violet-500/30" />}
    </span>
  );
}

export interface NetworkNode {
  id: string;
  label: string;
  icon: React.ElementType;
  gradient: string;
  enabled: boolean;
}

// Posiciones (en %) de hasta 4 agentes alrededor del orquestador
const POSITIONS = [
  { x: 14, y: 22 },
  { x: 86, y: 22 },
  { x: 86, y: 78 },
  { x: 14, y: 78 },
];
const CENTER = { x: 50, y: 50 };

/** Red neuronal animada: orquestador al centro, agentes alrededor, partículas viajando. */
export function AgentNetwork({
  nodes,
  busy,
  running,
  handoff,
}: {
  nodes: NetworkNode[];
  busy: string | null;
  running: boolean;
  handoff?: { from: string; to: string } | null;
}) {
  const shown = nodes.slice(0, POSITIONS.length);
  const pos = (id: string) => POSITIONS[shown.findIndex((n) => n.id === id)];
  const hf = handoff && pos(handoff.from) && pos(handoff.to) ? { a: pos(handoff.from), b: pos(handoff.to) } : null;

  return (
    <div className="relative h-[240px] w-full">
      <div className="ai-grid-bg absolute inset-0" />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ai-line" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f0abfc" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.8" />
          </linearGradient>
        </defs>
        {shown.map((n, i) => {
          const p = POSITIONS[i];
          const isBusy = busy === n.id && n.enabled && running;
          return (
            <g key={n.id}>
              <line
                x1={CENTER.x}
                y1={CENTER.y}
                x2={p.x}
                y2={p.y}
                stroke="url(#ai-line)"
                strokeWidth={isBusy ? 0.9 : 0.4}
                strokeDasharray={n.enabled ? "0" : "1.5 1.5"}
                opacity={n.enabled ? (isBusy ? 1 : 0.45) : 0.15}
                vectorEffect="non-scaling-stroke"
                style={{ transition: "all .4s" }}
              />
              {n.enabled && running && (
                <motion.circle
                  r={isBusy ? 1.6 : 1}
                  fill={isBusy ? "#ffffff" : "#e9d5ff"}
                  initial={{ cx: CENTER.x, cy: CENTER.y, opacity: 0 }}
                  animate={{ cx: [CENTER.x, p.x], cy: [CENTER.y, p.y], opacity: [0, 1, 0] }}
                  transition={{ duration: isBusy ? 0.9 : 2.4, repeat: Infinity, delay: i * 0.4, ease: "easeInOut" }}
                />
              )}
            </g>
          );
        })}
        {hf && (
          <motion.circle
            key={`${handoff!.from}-${handoff!.to}`}
            r={1.8}
            fill="#f0abfc"
            initial={{ cx: hf.a.x, cy: hf.a.y, opacity: 0 }}
            animate={{ cx: [hf.a.x, CENTER.x, hf.b.x], cy: [hf.a.y, CENTER.y, hf.b.y], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.4, ease: "easeInOut" }}
          />
        )}
      </svg>

      {/* Orquestador */}
      <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${CENTER.x}%`, top: `${CENTER.y}%` }}>
        <div className="relative flex h-16 w-16 items-center justify-center">
          <span className="ai-spin-slow absolute inset-0 rounded-full border border-dashed border-white/30" />
          <span className="absolute inset-2 rounded-full bg-gradient-to-br from-fuchsia-500 to-sky-500 opacity-60 blur-md" />
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-sky-500 shadow-lg shadow-fuchsia-500/40">
            <Sparkles className="h-5 w-5 text-white" />
          </span>
          {running && <span className="absolute inset-1 animate-ping rounded-full bg-fuchsia-400/20" />}
        </div>
      </div>

      {/* Agentes */}
      {shown.map((n, i) => {
        const p = POSITIONS[i];
        const Icon = n.icon;
        const isBusy = busy === n.id && n.enabled && running;
        return (
          <div
            key={n.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            <motion.div
              animate={isBusy ? { scale: [1, 1.15, 1] } : { scale: 1 }}
              transition={{ duration: 0.8, repeat: isBusy ? Infinity : 0 }}
              className={cn(
                "relative mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br shadow-lg transition",
                n.gradient,
                !n.enabled && "opacity-40 grayscale"
              )}
            >
              <Icon className="h-5 w-5 text-white" />
              {isBusy && <span className="absolute -inset-1.5 animate-ping rounded-2xl border-2 border-white/50" />}
            </motion.div>
            <div className="mt-1.5 whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-white/70">
              {n.label}
            </div>
            <div className="h-3 text-white/80">{isBusy && <TypingDots dotClassName="h-1 w-1" />}</div>
          </div>
        );
      })}
    </div>
  );
}
