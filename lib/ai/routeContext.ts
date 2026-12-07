import agentsConfig from "@/agents.config.json";

export interface ViewContext {
  route: string;
  agentId: string;
  agentName: string;
  model: string;
  viewLabel: string;
  status: string[]; // rotating "working" lines
  actions: { label: string; toast: string; prompt?: string }[];
  greeting: string;
  suggestions: string[];
  toasts: string[];
}

const VIEWS: Record<string, Omit<ViewContext, "route" | "agentId" | "agentName" | "model">> = {
  "/dashboard": {
    viewLabel: "Dashboard",
    status: [
      "Analizando las citas de los últimos 30 días…",
      "Detecté un pico de demanda los martes de 10 a 12 h",
      "Proyección de ingresos del mes: +12% vs. mes anterior",
      "3 KPIs con anomalías revisados: todo en rango ✅",
    ],
    actions: [
      { label: "Generar resumen del día", toast: "Agente Analista generó el resumen del día", prompt: "Genera el resumen del día" },
      { label: "Explicar KPIs", toast: "Explicación de KPIs enviada al Copiloto", prompt: "Explícame los KPIs" },
    ],
    greeting: "Estás en el **Dashboard**. El **Agente Analista** ya revisó tus indicadores: la asistencia subió **8%** esta semana y hay **2 huecos** en la agenda de mañana.",
    suggestions: ["Resumen del día", "Explícame los KPIs", "Resume la agenda de hoy", "¿Qué hicieron los agentes hoy?"],
    toasts: [
      "Agente Analista detectó +8% de asistencia esta semana",
      "Agente Analista actualizó la proyección de ingresos",
      "Agente Seguimiento confirmó 4 citas de mañana",
    ],
  },
  "/appointments": {
    viewLabel: "Citas",
    status: [
      "Revisando citas de mañana para enviar recordatorios…",
      "2 pacientes con alto riesgo de no asistir detectados",
      "Optimizando huecos libres de la agenda",
      "Recordatorios por WhatsApp programados ✅",
    ],
    actions: [
      { label: "Enviar recordatorios", toast: "📲 Agente Seguimiento envió 12 recordatorios por WhatsApp" },
      { label: "Ver huecos libres", toast: "Agente Seguimiento contactó a 5 pacientes en lista de espera", prompt: "¿Qué huecos libres tengo hoy?" },
    ],
    greeting: "Estás en **Citas**. El **Agente de Seguimiento** detectó **2 citas con riesgo de inasistencia** mañana y puede llenar **3 huecos** con pacientes en lista de espera.",
    suggestions: ["Agenda una limpieza para Ana López mañana a las 10", "Resume la agenda de hoy", "¿Qué huecos tengo mañana?", "Redacta un recordatorio para pacientes inactivos"],
    toasts: [
      "Agente Seguimiento agendó un recordatorio para María Fernanda López",
      "Agente Seguimiento confirmó la cita de Carlos Gutiérrez",
      "Agente Soporte reprogramó una cita a petición del paciente",
    ],
  },
  "/patients": {
    viewLabel: "Pacientes",
    status: [
      "Calculando lead score de cada paciente…",
      "Detecté 3 pacientes sin seguimiento en 30 días",
      "Clasificando pacientes por probabilidad de regreso",
      "Insignias de prioridad actualizadas ✅",
    ],
    actions: [
      { label: "Ver prioridades", toast: "Agente Ventas ordenó a tus pacientes por prioridad", prompt: "¿Qué pacientes tienen mayor probabilidad de agendar?" },
      { label: "Reactivar inactivos", toast: "💌 Campaña de reactivación enviada a 37 pacientes" },
    ],
    greeting: "Estás en **Pacientes**. El **Agente de Ventas** detectó **3 pacientes sin seguimiento** y marcó con insignias de IA a los de **alta prioridad**.",
    suggestions: ["¿Qué pacientes tienen mayor probabilidad de agendar?", "Redacta un recordatorio para pacientes inactivos", "Resumen del Agente de Ventas"],
    toasts: [
      "Agente Ventas marcó a 2 pacientes como oportunidad caliente 🔥",
      "Agente Seguimiento envió mensaje post-tratamiento a Daniela Ruiz",
      "Agente Ventas actualizó 12 lead scores",
    ],
  },
  "/services": {
    viewLabel: "Servicios",
    status: [
      "Analizando la demanda por tratamiento…",
      "Blanqueamiento: +22% de búsquedas este mes",
      "Sugerencia: paquete limpieza + blanqueamiento",
      "Precios comparados con la zona ✅",
    ],
    actions: [
      { label: "Sugerir paquete", toast: "🦷 Paquete 'Sonrisa Completa' sugerido: $2,900 MXN" },
      { label: "Optimizar precios", toast: "💡 Agente Analista sugiere +5% en ortodoncia" },
    ],
    greeting: "Estás en **Servicios**. El **Agente Analista** ve que el **blanqueamiento** subió **22%** en demanda; te sugiero crear un paquete con limpieza.",
    suggestions: ["¿Qué tratamientos debo promocionar?", "¿Cuánto cuesta un blanqueamiento?", "¿Cómo van los ingresos del mes?"],
    toasts: ["Agente Analista detectó alta demanda de blanqueamiento", "Agente Ventas propuso un paquete promocional"],
  },
  "/budgets": {
    viewLabel: "Presupuestos",
    status: [
      "Revisando presupuestos pendientes de respuesta…",
      "4 presupuestos llevan más de 3 días sin respuesta",
      "Calculando probabilidad de cierre por presupuesto",
      "Seguimientos sugeridos listos ✅",
    ],
    actions: [
      { label: "Dar seguimiento", toast: "📨 Agente Ventas envió seguimiento a 4 presupuestos" },
      { label: "Ofrecer descuento", toast: "🏷️ Descuento de 10% propuesto a presupuestos tibios" },
    ],
    greeting: "Estás en **Presupuestos**. El **Agente de Ventas** encontró **4 presupuestos sin respuesta** en más de 3 días, con un valor de **$38,400 MXN**.",
    suggestions: ["¿Qué presupuestos están por cerrar?", "¿Cómo van los ingresos del mes?"],
    toasts: ["Agente Ventas envió seguimiento de un presupuesto", "Agente Ventas recalculó la probabilidad de cierre"],
  },
  "/reports": {
    viewLabel: "Reportes",
    status: [
      "Generando insights del periodo…",
      "Los ingresos por ortodoncia crecieron 18%",
      "La tasa de cancelación bajó a 6%",
      "Reporte ejecutivo listo para exportar ✅",
    ],
    actions: [
      { label: "Resumen ejecutivo", toast: "Agente Analista redactó el resumen ejecutivo", prompt: "Genera el reporte ejecutivo" },
      { label: "Detectar anomalías", toast: "🔎 Sin anomalías críticas en el periodo" },
    ],
    greeting: "Estás en **Reportes**. El **Agente Analista** puede redactarte un **resumen ejecutivo** del periodo: ortodoncia **+18%**, cancelaciones a la baja.",
    suggestions: ["¿Cómo van los ingresos del mes?", "¿Qué tratamientos debo promocionar?"],
    toasts: ["Agente Analista generó un nuevo insight", "Agente Analista actualizó el reporte mensual"],
  },
  "/settings": {
    viewLabel: "Configuración",
    status: [
      "Verificando la configuración de la clínica…",
      "Guardrails activos: horario 08:00–20:00",
      "Human-in-the-loop habilitado ✅",
    ],
    actions: [{ label: "Auditar configuración", toast: "🛡️ Configuración verificada por el Agente de Soporte" }],
    greeting: "Estás en **Configuración**. El **Agente de Soporte** verificó que los guardrails y la aprobación humana están activos.",
    suggestions: ["¿Quién eres y cómo funcionas?", "¿Qué hicieron los agentes hoy?"],
    toasts: ["Agente Soporte verificó la configuración"],
  },
};

type Assignment = { agent: string; mode: string };

export function getViewContext(pathname: string): ViewContext | null {
  const route = Object.keys(VIEWS).find((r) => pathname === r || pathname.startsWith(r + "/"));
  if (!route) return null;
  const assignments = (agentsConfig.orchestration as unknown as { viewAssignments?: Record<string, Assignment> })
    .viewAssignments;
  const agentId = assignments?.[route]?.agent ?? "analista";
  const agent = agentsConfig.agents.find((a) => a.id === agentId);
  return {
    route,
    agentId,
    agentName: agent?.name ?? "Agente IA",
    model: agent?.model ?? agentsConfig.defaults.model,
    ...VIEWS[route],
  };
}

export function hashScore(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 100;
}
