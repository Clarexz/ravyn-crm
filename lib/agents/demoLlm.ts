// LLM preprogramado para el modo demo (D-08). Sin red ni aleatoriedad: reglas por palabra clave
// que PROPONEN tool_calls reales (con ids tomados de resultados previos) y redactan la respuesta
// final a partir de los resultados de las herramientas. Es una funcion pura de la conversacion.
// Cuando falta un dato que el usuario elige (cliente, horario, servicio...), la respuesta incluye una tarjeta
// de eleccion (lib/agents/chatCards.ts) en lugar de pedir que se escriba a mano. Los flujos viven en demoFlows*.ts.
import type { LlmClient, LlmRequest, LlmResponse } from "@/lib/agents/llm";
import { bookingFlow } from "@/lib/agents/demoFlowsBooking";
import { analystFlow, followUpFlow, receptionistFlow } from "@/lib/agents/demoFlowsOps";
import { salesFlow } from "@/lib/agents/demoFlowsSales";
import { collectHistory, makeCtx, nowFromSystem, packFromSystem, reply } from "@/lib/agents/demoKit";
import { classifyByKeywords } from "@/lib/agents/orchestrator";
import type { SpecialistName } from "@/lib/agents/prompts";

export { extractName } from "@/lib/agents/demoKit";

function detectAgent(system: string, text: string): SpecialistName {
  if (system.includes("agente Recepcionista")) return "receptionist";
  if (system.includes("agente de Ventas")) return "sales";
  if (system.includes("agente de Agenda")) return "booking";
  if (system.includes("agente de Seguimiento")) return "follow_up";
  if (system.includes("agente Analista")) return "analyst";
  return classifyByKeywords(text).agent;
}

export class DemoLlmClient implements LlmClient {
  async complete(request: LlmRequest): Promise<LlmResponse> {
    const first = request.messages.find((m) => m.role === "user");
    const text = first && first.role === "user" ? first.content : "";

    if (request.tier === "classifier") {
      const c = classifyByKeywords(text);
      return reply(JSON.stringify({ agent: c.agent, reason: c.reason }));
    }

    const history = collectHistory(request.messages);
    const allowed = new Set((request.tools ?? []).map((t) => t.name));
    const agent = detectAgent(request.system, text);
    const ctx = makeCtx(text, history, nowFromSystem(request.system), packFromSystem(request.system));

    let response: LlmResponse;
    switch (agent) {
      case "sales":
        response = salesFlow(ctx);
        break;
      case "booking":
        response = bookingFlow(ctx);
        break;
      case "follow_up":
        response = followUpFlow(ctx);
        break;
      case "analyst":
        response = analystFlow(ctx);
        break;
      default:
        response = receptionistFlow(ctx);
    }
    // Nunca se propone una herramienta que el agente no tiene disponible.
    if (allowed.size > 0 && response.toolCalls.some((c) => !allowed.has(c.name))) {
      return reply("Esa solicitud no corresponde a mi área. Reformula el mensaje o pide ayuda a otro agente.");
    }
    return response;
  }
}
