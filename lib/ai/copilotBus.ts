/**
 * Puente ligero entre cualquier vista del CRM y el Copiloto flotante.
 * - askCopilot(): abre el copiloto y le envía una pregunta (con datos opcionales).
 * - setDashboardSnapshot(): las vistas publican sus métricas para que el copiloto
 *   pueda explicarlas con números reales.
 */

export const COPILOT_ASK_EVENT = "ravyn:copilot-ask";

export type CopilotPayload = Record<string, unknown>;

export interface CopilotAskDetail {
  prompt: string;
  payload?: CopilotPayload;
}

export function askCopilot(prompt: string, payload?: CopilotPayload) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CopilotAskDetail>(COPILOT_ASK_EVENT, { detail: { prompt, payload } }));
}

export interface DashboardSnapshot {
  today: number;
  week: number;
  pending: number;
  noShow: number;
  total30: number;
  completed30: number;
  cancelled30: number;
  updatedAt: number;
}

let snapshot: DashboardSnapshot | null = null;

export function setDashboardSnapshot(s: Omit<DashboardSnapshot, "updatedAt">) {
  snapshot = { ...s, updatedAt: Date.now() };
}

export function getDashboardSnapshot(): DashboardSnapshot | null {
  return snapshot;
}
