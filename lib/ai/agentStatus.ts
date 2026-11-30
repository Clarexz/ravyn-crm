"use client";

import { useSyncExternalStore } from "react";
import agentsConfig from "@/agents.config.json";

// Estado compartido (demo) de los agentes: qué agentes están activos y si la
// orquestación corre. Lo usan el Centro de Agentes y el Copiloto para que
// "N agentes en línea" refleje los agentes en pausa.

export interface AgentStatus {
  enabled: Record<string, boolean>;
  running: boolean;
}

const KEY = "ravyn-ai-agent-status";

const DEFAULT: AgentStatus = {
  enabled: Object.fromEntries(agentsConfig.agents.map((a) => [a.id, a.enabled])),
  running: true,
};

let state: AgentStatus = DEFAULT;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AgentStatus>;
      state = {
        enabled: { ...DEFAULT.enabled, ...(parsed.enabled ?? {}) },
        running: parsed.running ?? true,
      };
    }
  } catch {
    // sin almacenamiento: usar valores por defecto
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot() {
  load();
  return state;
}

export function setAgentStatus(update: (s: AgentStatus) => AgentStatus) {
  load();
  state = update(state);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // ignorar
  }
  listeners.forEach((l) => l());
}

export function useAgentStatus() {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT);
}

export function onlineCount(s: AgentStatus) {
  return s.running ? Object.values(s.enabled).filter(Boolean).length : 0;
}
