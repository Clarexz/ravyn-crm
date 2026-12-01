// Asignación de agentes por pestaña (modo demo: textos simulados). Los nombres e ids salen de agents.config.json
// y coinciden con lib/agents (orchestrator, receptionist, sales, booking, follow_up, analyst).
import agentsConfig from "@/agents.config.json";
import type { Labels } from "@/lib/industry/packs";

export interface ViewContext {
  route: string;
  agentId: string;
  agentName: string;
  model: string;
  viewLabel: string;
  status: string[]; // líneas rotativas de "trabajando"
  actions: { label: string; toast: string }[];
  greeting: string;
  suggestions: string[];
  toasts: string[];
}

type ViewText = Omit<ViewContext, "route" | "agentId" | "agentName" | "model">;
type Assignment = { agent: string; mode: string };

const lc = (s: string) => s.toLowerCase();

function buildViews(labels: Labels): Record<string, ViewText> {
  const contacts = lc(labels.contact.plural);
  const Contacts = labels.contact.plural;
  const bookings = lc(labels.booking.plural);
  const Bookings = labels.booking.plural;
  const budgets = lc(labels.budget.plural);
  const Budgets = labels.budget.plural;
  const Items = labels.item.plural;
  return {
    "/dashboard": {
      viewLabel: "Dashboard",
      status: [
        `Analizando las ${bookings} de los últimos 30 días…`,
        "Detecté un pico de demanda los martes de 10 a 12 h",
        "Proyección de ingresos del mes: +12% vs. mes anterior",
        "3 indicadores con anomalías revisados: todo en rango ✅",
      ],
      actions: [
        { label: "Generar resumen del día", toast: "📊 Analista generó el resumen del día" },
        { label: "Explicar indicadores", toast: "🧠 Explicación de indicadores enviada al Copiloto" },
      ],
      greeting: `Estás en el **Dashboard**. El agente **Analista** ya revisó tus indicadores: la asistencia subió **8%** esta semana y hay **2 huecos** en la agenda de mañana.`,
      suggestions: ["Resume la agenda de hoy", "¿Cómo van los ingresos del mes?", `¿Qué ${lc(labels.item.plural)} debo promocionar?`],
      toasts: ["Analista detectó +8% de asistencia esta semana", "Analista actualizó la proyección de ingresos", `Seguimiento confirmó 4 ${bookings} de mañana`],
    },
    "/appointments": {
      viewLabel: Bookings,
      status: [
        `Revisando ${bookings} de mañana para enviar recordatorios…`,
        `2 ${contacts} con alto riesgo de no asistir detectados`,
        "Optimizando huecos libres de la agenda",
        "Disponibilidad al día ✅",
      ],
      actions: [
        { label: "Revisar disponibilidad", toast: "🗓️ Agenda revisó la disponibilidad de la semana: 3 huecos libres" },
        { label: "Llenar huecos", toast: `🗓️ Agenda propuso ${contacts} de la lista de espera para 3 huecos (pendiente de tu aprobación)` },
      ],
      greeting: `Estás en **${Bookings}**. El agente de **Agenda** detectó **2 ${bookings} con riesgo de inasistencia** mañana y puede llenar **3 huecos** libres.`,
      suggestions: ["Resume la agenda de hoy", `Redacta un recordatorio para ${contacts} inactivos`, `¿Qué ${contacts} tienen mayor probabilidad de agendar?`],
      toasts: [`Agenda detectó un hueco libre mañana a las 11:00`, `Seguimiento programó un recordatorio de ${lc(labels.booking.singular)}`, `Agenda propuso reprogramar una ${lc(labels.booking.singular)} (requiere aprobación)`],
    },
    "/patients": {
      viewLabel: Contacts,
      status: [
        `Calculando prioridad de cada ${lc(labels.contact.singular)}…`,
        `Detecté 3 ${contacts} sin seguimiento en 30 días`,
        `Clasificando ${contacts} por probabilidad de regreso`,
        "Insignias de prioridad actualizadas ✅",
      ],
      actions: [
        { label: "Ver prioridades", toast: `🔥 Recepcionista ordenó tus ${contacts} por prioridad` },
        { label: "Reactivar inactivos", toast: `💌 Seguimiento preparó una campaña de reactivación (pendiente de tu aprobación)` },
      ],
      greeting: `Estás en **${Contacts}**. La **Recepcionista** detectó **3 ${contacts} sin seguimiento** y marcó con insignias de IA a los de **alta prioridad**.`,
      suggestions: [`¿Qué ${contacts} tienen mayor probabilidad de agendar?`, `Redacta un recordatorio para ${contacts} inactivos`, "¿Cómo van los ingresos del mes?"],
      toasts: [`Ventas marcó a 2 ${contacts} como oportunidad caliente 🔥`, `Seguimiento detectó ${contacts} sin respuesta en 3 días`, "Recepcionista actualizó 12 prioridades"],
    },
    "/services": {
      viewLabel: Items,
      status: [
        `Analizando la demanda por ${lc(labels.item.singular)}…`,
        "El más solicitado subió 22% este mes",
        "Sugerencia: crear un paquete combinando los dos más pedidos",
        "Precios comparados con tu historial ✅",
      ],
      actions: [
        { label: "Sugerir paquete", toast: "💡 Analista sugiere un paquete combinado con 10% de descuento" },
        { label: "Revisar precios", toast: "💡 Analista sugiere +5% en el elemento de mayor demanda" },
      ],
      greeting: `Estás en **${Items}**. El agente **Analista** ve que el más solicitado subió **22%** en demanda; te sugiero armar un paquete.`,
      suggestions: [`¿Qué ${lc(labels.item.plural)} debo promocionar?`, "¿Cómo van los ingresos del mes?"],
      toasts: ["Analista detectó alta demanda en un elemento de tu catálogo", "Ventas propuso un paquete promocional"],
    },
    "/budgets": {
      viewLabel: Budgets,
      status: [
        `Revisando ${budgets} pendientes de respuesta…`,
        `4 ${budgets} llevan más de 3 días sin respuesta`,
        "Calculando probabilidad de cierre",
        "Seguimientos sugeridos listos ✅",
      ],
      actions: [
        { label: "Dar seguimiento", toast: `📨 Ventas preparó seguimiento para 4 ${budgets} (pendiente de tu aprobación)` },
        { label: "Ofrecer descuento", toast: `🏷️ Ventas propone 10% de descuento a los ${budgets} tibios` },
      ],
      greeting: `Estás en **${Budgets}**. El agente de **Ventas** encontró **4 ${budgets} sin respuesta** en más de 3 días, con un valor de **$38,400 MXN**.`,
      suggestions: [`¿Qué ${contacts} tienen mayor probabilidad de agendar?`, "¿Cómo van los ingresos del mes?"],
      toasts: [`Ventas recalculó la probabilidad de cierre de tus ${budgets}`, `Seguimiento sugiere contactar un ${lc(labels.budget.singular)} sin respuesta`],
    },
    "/pipeline": {
      viewLabel: "Embudo",
      status: [
        "Buscando oportunidades detenidas…",
        "3 oportunidades llevan más de 5 días en la misma etapa",
        "Programando recordatorios de seguimiento",
        "Embudo revisado ✅",
      ],
      actions: [
        { label: "Dar seguimiento", toast: "⏰ Seguimiento programó recordatorios para 3 oportunidades detenidas" },
        { label: "Revisar embudo", toast: "🔎 Seguimiento revisó el embudo: 2 oportunidades listas para avanzar de etapa" },
      ],
      greeting: `Estás en el **Embudo**. El agente de **Seguimiento** encontró **3 oportunidades detenidas** y propone recordatorios para reactivarlas.`,
      suggestions: [`¿Qué ${contacts} tienen mayor probabilidad de agendar?`, "¿Cómo van los ingresos del mes?"],
      toasts: ["Seguimiento detectó una oportunidad sin respuesta en 5 días", "Ventas sugiere avanzar una oportunidad a negociación"],
    },
    "/reports": {
      viewLabel: "Reportes",
      status: [
        "Generando insights del periodo…",
        "Los ingresos del mejor servicio crecieron 18%",
        "La tasa de cancelación bajó a 6%",
        "Reporte ejecutivo listo para exportar ✅",
      ],
      actions: [
        { label: "Resumen ejecutivo", toast: "📄 Analista redactó el resumen ejecutivo" },
        { label: "Detectar anomalías", toast: "🔎 Sin anomalías críticas en el periodo" },
      ],
      greeting: "Estás en **Reportes**. El agente **Analista** puede redactarte un **resumen ejecutivo** del periodo: ingresos **+18%**, cancelaciones a la baja.",
      suggestions: ["¿Cómo van los ingresos del mes?", `¿Qué ${lc(labels.item.plural)} debo promocionar?`],
      toasts: ["Analista generó un nuevo insight", "Analista actualizó el reporte mensual"],
    },
    "/settings": {
      viewLabel: "Configuración",
      status: ["Verificando la configuración del negocio…", "Guardrails activos: horario 08:00–20:00", "Aprobación humana habilitada ✅"],
      actions: [{ label: "Auditar configuración", toast: "🛡️ Orquestador verificó la configuración y los guardrails" }],
      greeting: "Estás en **Configuración**. El **Orquestador** verificó que los guardrails y la aprobación humana están activos.",
      suggestions: ["Resume la agenda de hoy"],
      toasts: ["Orquestador verificó la configuración"],
    },
    "/agents": {
      viewLabel: "Centro de Agentes",
      status: ["Coordinando a los 6 agentes…", "Clasificando peticiones y turnándolas al especialista", "Acciones sensibles en espera de tu aprobación"],
      actions: [{ label: "Estado de agentes", toast: "✅ Los 6 agentes están en línea" }],
      greeting: "Estás en el **Centro de Agentes**. El **Orquestador** coordina a los 6 agentes; las acciones sensibles esperan tu aprobación.",
      suggestions: ["Resume la agenda de hoy", "¿Cómo van los ingresos del mes?"],
      toasts: ["Orquestador turnó una petición a Ventas"],
    },
  };
}

export function getViewContext(pathname: string, labels: Labels): ViewContext | null {
  const views = buildViews(labels);
  const route = Object.keys(views).find((r) => pathname === r || pathname.startsWith(r + "/"));
  if (!route) return null;
  const assignments = (agentsConfig.orchestration as unknown as { viewAssignments?: Record<string, Assignment> }).viewAssignments;
  const agentId = assignments?.[route]?.agent ?? "analyst";
  const agent = agentsConfig.agents.find((a) => a.id === agentId);
  return {
    route,
    agentId,
    agentName: agent?.name ?? "Agente IA",
    model: agent?.model ?? agentsConfig.defaults.model,
    ...views[route],
  };
}

export function hashScore(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 100;
}
