// Catalogo de agentes para el Centro de agentes: nombre, funcion y sugerencias segun el giro de la organizacion.
// Sin dependencias de servidor: lo usan componentes cliente. Los sustantivos salen del vocabulario del giro.
import { AGENT_TOOL_PERMISSIONS } from "@/lib/agents/permissions";
import { AGENT_META } from "@/lib/agents/ui";
import type { Labels } from "@/lib/industry/packs";
import type { AgentName } from "@/types/database";

export type AgentCatalogEntry = {
  id: AgentName;
  label: string;
  description: string;
  color: string;
  toolCount: number;
  greeting: string;
  suggestions: string[];
};

export const CATALOG_ORDER: AgentName[] = ["orchestrator", "receptionist", "sales", "booking", "follow_up", "analyst"];

const lc = (s: string) => s.toLowerCase();

export function buildAgentCatalog(labels: Labels): AgentCatalogEntry[] {
  const contacts = lc(labels.contact.plural);
  const contact = lc(labels.contact.singular);
  const bookings = lc(labels.booking.plural);
  const booking = `una ${lc(labels.booking.singular)}`;
  const budgets = lc(labels.budget.plural);
  const text: Record<AgentName, Pick<AgentCatalogEntry, "description" | "greeting" | "suggestions">> = {
    orchestrator: {
      description: `Entiende tu petición y la turna al agente indicado. Ideal si no sabes por dónde empezar.`,
      greeting: "Hola, soy el orquestador. Dime qué necesitas y lo paso al agente indicado. Las acciones sensibles quedan en la bandeja para tu aprobación.",
      suggestions: [`Cotiza con 20% de descuento`, `¿Qué disponibilidad hay mañana?`, `Dame el reporte de métricas de la semana`, `¿Qué prospectos llevan días sin respuesta?`],
    },
    receptionist: {
      description: `Primera atención: busca ${contacts}, da de alta nuevos y registra sus notas.`,
      greeting: `Hola, soy la recepcionista. Puedo buscar ${contacts}, darlos de alta y registrar sus notas.`,
      suggestions: [`Busca la ficha de un ${contact}`, `Quiero dar de alta a un ${contact} nuevo`, `Registra una nota`, `¿Qué horarios hay disponibles mañana?`],
    },
    sales: {
      description: `Cotiza ${budgets}, abre oportunidades y las avanza por el embudo.`,
      greeting: `Hola, soy el agente de ventas. Puedo cotizar, abrir oportunidades y avanzarlas en el embudo.`,
      suggestions: [`Cotiza con 20% de descuento`, `Abre una oportunidad`, `Muestra las oportunidades en negociación`, `Mueve una oportunidad de etapa`],
    },
    booking: {
      description: `Consulta disponibilidad y crea, reprograma o cancela ${bookings}.`,
      greeting: `Hola, soy el agente de agenda. Puedo revisar disponibilidad y gestionar ${bookings}.`,
      suggestions: [`¿Qué disponibilidad hay mañana?`, `Muestra la disponibilidad de esta semana`, `Reprograma ${booking}`, `Cancela ${booking}`],
    },
    follow_up: {
      description: `Detecta oportunidades detenidas y programa recordatorios y tareas de seguimiento.`,
      greeting: `Hola, soy el agente de seguimiento. Busco oportunidades sin respuesta y programo recordatorios.`,
      suggestions: [`¿Qué prospectos llevan días sin respuesta?`, `Programa un recordatorio de seguimiento`, `Dale seguimiento a los prospectos sin respuesta`],
    },
    analyst: {
      description: `Resume métricas, ingresos y conversión en un reporte ejecutivo.`,
      greeting: `Hola, soy el analista. Puedo darte métricas del negocio y un resumen ejecutivo.`,
      suggestions: [`Genera el resumen ejecutivo`, `¿Cómo va la conversión este mes?`, `¿Qué oportunidades llevan días detenidas?`],
    },
  };
  return CATALOG_ORDER.map((id) => ({
    id,
    label: AGENT_META[id].label,
    color: AGENT_META[id].color,
    toolCount: AGENT_TOOL_PERMISSIONS[id].length,
    ...text[id],
  }));
}

export function findCatalogEntry(labels: Labels, id: string): AgentCatalogEntry | undefined {
  return buildAgentCatalog(labels).find((a) => a.id === id);
}
