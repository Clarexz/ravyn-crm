"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Tres puntos: indicador de "escribiendo…". Hereda el color del texto. */
export function TypingDots({ className, dotClassName }: { className?: string; dotClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-[3px]", className)} aria-label="Escribiendo">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn("ai-typing-dot h-1 w-1 rounded-full bg-current", dotClassName)}
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

/** Número que cuenta suavemente hasta su valor. */
export function AnimatedNumber({ value, decimals = 0, suffix = "", className }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const [display, setDisplay] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const controls = animate(from.current, value, { duration: 0.6, ease: "easeOut", onUpdate: setDisplay });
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

/** Barra fina indeterminada: "procesando". */
export function ActivityLine({ active, className, barClassName }: { active: boolean; className?: string; barClassName?: string }) {
  return (
    <div className={cn("h-px w-full overflow-hidden", className)}>
      {active && <div className={cn("ai-indeterminate h-full w-1/3 bg-current", barClassName)} />}
    </div>
  );
}

/** Avatar del copiloto. */
export function AIAvatar({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white ring-1 ring-inset ring-white/10 dark:bg-white dark:text-[#0F172A]", className)}
      style={{ width: size, height: size }}
    >
      <Sparkles style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.25} />
    </span>
  );
}

export interface NetworkNode {
  id: string;
  label: string;
  icon: React.ElementType;
  color: string; // clase de color de texto, p.ej. text-emerald-400
  hex: string;
  enabled: boolean;
}

const POSITIONS = [
  { x: 16, y: 24 },
  { x: 84, y: 24 },
  { x: 84, y: 76 },
  { x: 16, y: 76 },
];
const CENTER = { x: 50, y: 50 };

/** Diagrama del orquestador: muestra en vivo qué agente recibe trabajo. */
export function AgentNetwork({ nodes, busy, running }: { nodes: NetworkNode[]; busy: string | null; running: boolean }) {
  const shown = nodes.slice(0, POSITIONS.length);
  return (
    <div className="relative h-[220px] w-full">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {shown.map((n, i) => {
          const p = POSITIONS[i];
          const isBusy = busy === n.id && n.enabled && running;
          return (
            <g key={n.id}>
              <line
                x1={CENTER.x} y1={CENTER.y} x2={p.x} y2={p.y}
                stroke={isBusy ? n.hex : "rgba(255,255,255,0.14)"}
                strokeWidth={1}
                strokeDasharray={n.enabled ? undefined : "3 3"}
                vectorEffect="non-scaling-stroke"
                style={{ transition: "stroke .3s" }}
              />
              {isBusy && (
                <motion.circle
                  r={0.9}
                  fill={n.hex}
                  initial={{ cx: CENTER.x, cy: CENTER.y, opacity: 0 }}
                  animate={{ cx: [CENTER.x, p.x], cy: [CENTER.y, p.y], opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 1.1, ease: "easeInOut" }}
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${CENTER.x}%`, top: `${CENTER.y}%` }}>
        <div className="flex flex-col items-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0F172A] shadow-[0_0_0_6px_rgba(255,255,255,0.04)]">
            <Sparkles className="h-4 w-4" strokeWidth={2.25} />
          </span>
          <span className="mt-1.5 text-[10px] font-medium text-white/50">Orquestador</span>
        </div>
      </div>

      {shown.map((n, i) => {
        const p = POSITIONS[i];
        const Icon = n.icon;
        const isBusy = busy === n.id && n.enabled && running;
        return (
          <div key={n.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg border bg-[#0F172A] transition-colors duration-300",
                  isBusy ? "border-current" : "border-white/10",
                  n.enabled ? n.color : "text-white/25"
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="mt-1.5 flex h-3 items-center gap-1 whitespace-nowrap text-[10px] font-medium text-white/60">
                {n.label}
                {isBusy && <TypingDots className={n.color} />}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
