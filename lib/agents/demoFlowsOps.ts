// Flujos de demo de la Recepcionista, Seguimiento y Analista. Mismo principio que Ventas y Agenda: lo que falta se elige
// de una tarjeta (cliente, nota, prospectos a atender, accion, periodo) en lugar de pedir que se escriba a mano.
import {
  DAY_MS, call, choice, contactListReply, contactsOf, dataOf, daysOf, extractName, extractWindowHours,
  laEl, lc, last, money, normalize, quotedIn, reply, resolveContact, shortDate, slotTime, special, targetDate, una,
  type FlowCtx, type Row,
} from "@/lib/agents/demoKit";
import type { LlmResponse, LlmToolCall } from "@/lib/agents/llm";
import { formatInZone } from "@/lib/industry/time";
import { STAGE_LABELS, isStage } from "@/lib/pipeline/stages";

const stageLabel = (s: string): string => (isStage(s) ? STAGE_LABELS[s] : s);
const plural = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`);

// =====================================================================================
// Recepcionista
// =====================================================================================

// Notas de ejemplo para elegir (por giro): el usuario las toca en lugar de redactarlas.
const NOTE_PRESETS: Record<string, string[]> = {
  health: ["Prefiere citas por la tarde", "Pidió recordatorio por WhatsApp un día antes", "Tiene sensibilidad dental; avisar al doctor"],
  restaurant: ["Prefiere mesa en terraza", "Alergia a los frutos secos", "Celebra su cumpleaños este mes"],
  real_estate: ["Busca departamento de 2 recámaras", "Presupuesto aproximado de $2.5 M", "Prefiere visitas entre semana"],
  professional_services: ["El contacto principal es el director", "Prefiere reuniones por videollamada", "Pidió la propuesta por escrito"],
};
const DEFAULT_NOTES = ["Prefiere contacto por WhatsApp", "Pidió que le llamen por la tarde", "Cliente referido por otro cliente"];

export function receptionistFlow(c: FlowCtx): LlmResponse {
  const { n, pack } = c;
  const wantsNote = /\b(nota|notas|anota|apunta)\b/.test(n);
  const wantsCreate = /\b(alta|registr|nuevo cliente|nuevo contacto|dar de alta)/.test(n);
  const wantsSearch = /\b(busca|buscar|ficha|expediente|datos de|informacion de|quien es)\b/.test(n);
  const wantsHours = /(horarios?|disponib|hay lugar|libres?)\b/.test(n);

  if (wantsNote) return noteFlow(c);
  if (wantsCreate) return createFlow(c);
  if (wantsSearch) return searchFlow(c);
  if (wantsHours) return hoursFlow(c);

  // Saludo o consulta general: presenta lo que puede hacer y deja arrancar con un clic.
  const noun = lc(pack.labels.contact.singular);
  return reply(pack.agent.greeting, [
    choice({
      id: "start",
      prompt: "¿Por dónde empezamos?",
      options: [
        { id: `Busca la ficha de un ${noun}`, label: `Buscar la ficha de un ${noun}`, detail: "Elige de la lista" },
        { id: `Quiero dar de alta a un ${noun} nuevo`, label: `Dar de alta a un ${noun} nuevo`, detail: "Nombre y teléfono" },
        { id: "¿Qué horarios hay disponibles mañana?", label: "Ver horarios disponibles", detail: "Mañana" },
      ],
      replyTemplate: "{id}",
    }),
  ]);
}

function createFlow(c: FlowCtx): LlmResponse {
  const { clean, history, pack } = c;
  const contact = lc(pack.labels.contact.singular);
  const name = extractName(clean);
  if (!name) {
    return reply(`Con gusto. ¿Cómo se llama ${contact === "paciente" ? "el paciente" : `el ${contact}`} y cuál es su teléfono o correo? Por ejemplo: "Registra a Laura Pérez, teléfono 55 1234 5678".`);
  }
  if (history.length === 0) return call(history, "search_contact", { query: name, limit: 5 });
  const created = last(history, "create_contact");
  if (created) {
    const s = special(created);
    if (s) return reply(s);
    const d = (created.result as { ok: true; data: { created: boolean; contact: Row } }).data;
    const nm = String(d.contact.full_name);
    if (!d.created) return reply(`${nm} ya existía con esos datos; no lo dupliqué.`, [nextSteps(nm)]);
    const hasData = Boolean(d.contact.phone || d.contact.email);
    return reply(`Listo: di de alta a ${nm}${hasData ? "" : ", sin teléfono ni correo todavía"}. ¿Qué sigue?`, [nextSteps(nm)]);
  }
  const search = last(history, "search_contact");
  const s = special(search);
  if (s) return reply(s);
  const found = contactsOf(search).find((ct) => normalize(String(ct.full_name)) === normalize(name));
  if (found) return reply(`${name} ya está registrado; no lo dupliqué.`, [nextSteps(String(found.full_name))]);
  const phone = /\+?\d[\d\s\-().]{5,}\d/.exec(clean)?.[0].trim();
  const email = /[\w.+-]+@[\w-]+\.[\w.-]+/.exec(clean)?.[0];
  return call(history, "create_contact", { full_name: name, ...(phone ? { phone } : {}), ...(email ? { email } : {}) });
}

function nextSteps(name: string) {
  return choice({
    id: "next",
    prompt: "Siguiente paso",
    options: [
      { id: `Busca la ficha de ${name}`, label: "Ver su ficha", detail: name },
      { id: `Registra una nota para ${name}`, label: "Agregar una nota", detail: "Elige una de ejemplo" },
    ],
    replyTemplate: "{id}",
  });
}

function searchFlow(c: FlowCtx): LlmResponse {
  const { clean, history, pack } = c;
  const name = extractName(clean);
  if (history.length === 0) return call(history, "search_contact", name ? { query: name, limit: 5 } : { limit: 6 });
  const search = history.find((e) => e.name === "search_contact");
  if (!name) {
    return contactListReply(
      c,
      search,
      `Estos son los ${lc(pack.labels.contact.plural)} más recientes.`,
      `¿De qué ${lc(pack.labels.contact.singular)} quieres la ficha?`,
      "Busca la ficha de {label}",
      `Todavía no hay ${lc(pack.labels.contact.plural)} registrados.`,
    );
  }
  const step = resolveContact(c, name, (label) => `Busca la ficha de ${label}`, `Elige ${laEl(pack.labels.contact.singular)} correcto.`);
  if (step.response) return step.response;
  const ct = step.contact;
  const nm = String(ct.full_name);
  const bookings = (ct.upcoming_bookings as Row[] | undefined) ?? [];
  const opps = (ct.opportunities as Row[] | undefined) ?? [];
  const lines = [
    `Ficha de ${nm}`,
    `• Contacto: ${[ct.phone, ct.email].filter(Boolean).join(" · ") || "sin teléfono ni correo"}`,
    ...(ct.company_name ? [`• Empresa: ${String(ct.company_name)}`] : []),
    ...(Array.isArray(ct.tags) && ct.tags.length > 0 ? [`• Etiquetas: ${(ct.tags as string[]).join(", ")}`] : []),
    `• ${pack.labels.booking.plural} próximas: ${bookings.length === 0 ? "ninguna" : bookings.map((b) => formatInZone(String(b.scheduled_at), pack.timezone)).join(", ")}`,
    ...(opps.length > 0 ? [`• ${pack.labels.pipeline.plural}: ${opps.map((o) => `${String(o.title)} (${stageLabel(String(o.stage))})`).join("; ")}`] : []),
    ...(typeof ct.notes === "string" && ct.notes ? [`• Notas: ${ct.notes.split("\n").slice(-2).join(" / ").slice(0, 220)}`] : []),
  ];
  return reply(lines.join("\n"), [nextSteps(nm)]);
}

function noteFlow(c: FlowCtx): LlmResponse {
  const { text, clean, history, pack } = c;
  const name = extractName(clean);
  const note = quotedIn(text) ?? /:\s*(.+)$/.exec(text)?.[1]?.trim() ?? null;
  if (history.length === 0) return call(history, "search_contact", name ? { query: name, limit: 5 } : { limit: 6 });
  const saved = last(history, "update_contact_notes");
  if (saved) return reply(special(saved) ?? "Listo: agregué la nota al expediente.");
  const search = history.find((e) => e.name === "search_contact");
  if (!name) {
    return contactListReply(
      c,
      search,
      "Claro. Primero elige a quién va la nota.",
      `¿En qué ${lc(pack.labels.contact.singular)} registro la nota?`,
      note ? `Registra la nota "${note}" para {label}` : "Registra una nota para {label}",
      `Todavía no hay ${lc(pack.labels.contact.plural)} registrados.`,
    );
  }
  const step = resolveContact(c, name, (label) => (note ? `Registra la nota "${note}" para ${label}` : `Registra una nota para ${label}`), `Elige ${laEl(pack.labels.contact.singular)} correcto.`);
  if (step.response) return step.response;
  const nm = String(step.contact.full_name);
  if (!note) {
    const presets = NOTE_PRESETS[pack.id] ?? DEFAULT_NOTES;
    return reply(`¿Qué nota registro en el expediente de ${nm}?`, [
      choice({
        id: "note",
        prompt: "Elige una nota",
        options: presets.map((p) => ({ id: p, label: p })),
        replyTemplate: `Registra la nota "{label}" para ${nm}`,
        customInput: { placeholder: "Escribe tu propia nota" },
      }),
    ]);
  }
  return call(history, "update_contact_notes", { contact_id: step.contact.id, note });
}

function hoursFlow(c: FlowCtx): LlmResponse {
  const { clean, history, now, pack } = c;
  const date = targetDate(clean, now);
  if (history.length === 0) return call(history, "check_availability", { date_from: date, date_to: date, duration_minutes: 30 });
  const availability = last(history, "check_availability");
  const err = special(availability);
  if (err) return reply(err);
  const slots = daysOf(availability).flatMap((d) => d.slots);
  if (slots.length === 0) return reply(`No hay horarios libres el ${shortDate(date)}. ¿Reviso otro día?`);
  const shown = slots.filter((_, i) => i % 2 === 0).slice(0, 8).map(slotTime).join(", ");
  return reply(`El ${shortDate(date)} hay ${plural(slots.length, "horario libre", "horarios libres")}: ${shown} h. Para apartar ${una(pack.labels.booking.singular)}, pásate con el agente de Agenda.`);
}

// =====================================================================================
// Seguimiento
// =====================================================================================

export function followUpFlow(c: FlowCtx): LlmResponse {
  const { text, n } = c;
  const nt = normalize(text);
  if (/sin respuesta de \d+ dias?:/.test(nt)) return chosenFlow(c);
  const hours = extractWindowHours(c.clean);
  if (hours === undefined && /(recordatorio|recuerd)/.test(n)) return reminderFlow(c);
  if (hours === undefined && /\b(que|cuales|cuantos|muestra|muestrame|lista|revisa|ver)\b/.test(n) && /(prospecto|oportunidad|cotizacion|respuesta|detenid|estancad|dias)/.test(n)) return reviewFlow(c);
  return legacyFlow(c);
}

type Stale = { id: string; contact_id?: string; title: string; stage: string; value: number; assigned_to?: string; days_since_activity: number; hours_since_activity: number };

function staleOf(entry: ReturnType<typeof last>): Stale[] {
  return (dataOf<{ opportunities?: Row[] }>(entry)?.opportunities ?? []).map((o) => ({
    id: String(o.id),
    contact_id: typeof o.contact_id === "string" ? o.contact_id : undefined,
    title: String(o.title),
    stage: String(o.stage),
    value: Number(o.value ?? 0),
    assigned_to: typeof o.assigned_to === "string" ? o.assigned_to : undefined,
    days_since_activity: Number(o.days_since_activity ?? 0),
    hours_since_activity: Number(o.hours_since_activity ?? 0),
  }));
}

function reviewFlow(c: FlowCtx): LlmResponse {
  const { history } = c;
  const days = 7;
  if (history.length === 0) return call(history, "find_stale_opportunities", { days, limit: 10 });
  const stale = last(history, "find_stale_opportunities");
  const err = special(stale);
  if (err) return reply(err);
  const opps = staleOf(stale);
  if (opps.length === 0) return reply(`No hay prospectos sin actividad en los últimos ${days} días. Todo al día.`);
  const shown = opps.slice(0, 8);
  const lines = shown.map((o) => `• ${o.title}: ${plural(o.days_since_activity, "día", "días")} sin actividad · ${stageLabel(o.stage)} · ${money(o.value)}`);
  return reply(`Encontré ${plural(opps.length, "prospecto", "prospectos")} sin respuesta en los últimos ${days} días:\n${lines.join("\n")}\nElige a quiénes les doy seguimiento.`, [
    choice({
      id: "stale",
      prompt: "¿A quiénes les damos seguimiento?",
      multi: true,
      options: shown.map((o) => ({ id: o.id, label: o.title, detail: `${stageLabel(o.stage)} · ${plural(o.days_since_activity, "día", "días")} sin actividad` })),
      replyTemplate: `Seguimiento a prospectos sin respuesta de ${days} días: {label}`,
      confirmLabel: "Dar seguimiento",
    }),
  ]);
}

function chosenFlow(c: FlowCtx): LlmResponse {
  const { text, history, now } = c;
  const nt = normalize(text);
  const hours = extractWindowHours(c.clean) ?? 168;
  if (history.length === 0) return call(history, "find_stale_opportunities", { hours, limit: 50 });

  const done = history.filter((e) => e.name === "create_task" || e.name === "set_reminder");
  if (done.length > 0) {
    const pendings = done.map(special).filter((m): m is string => m !== null);
    const ok = done.length - pendings.length;
    const kind = done[0].name === "set_reminder" ? "recordatorio" : "tarea";
    return reply(
      [ok > 0 ? `Listo: dejé ${plural(ok, kind, kind === "tarea" ? "tareas" : "recordatorios")} de seguimiento.` : "", ...pendings].filter(Boolean).join(" "),
    );
  }
  const stale = last(history, "find_stale_opportunities");
  const err = special(stale);
  if (err) return reply(err);
  const all = staleOf(stale);
  const matched = all.filter((o) => nt.includes(normalize(o.title)));
  if (matched.length === 0) return reply("No identifiqué a qué prospectos te refieres. Pídeme de nuevo la lista de prospectos sin respuesta y elígelos ahí.");

  const wantsTask = /\btarea/.test(nt.replace(normalize(matched.map((m) => m.title).join(" ")), ""));
  const wantsReminder = /\brecordatorio/.test(nt.replace(normalize(matched.map((m) => m.title).join(" ")), ""));
  if (!wantsTask && !wantsReminder) {
    const days = Math.max(1, Math.round(hours / 24));
    const titles = matched.map((m) => m.title).join(", ");
    return reply(`Perfecto: ${plural(matched.length, "prospecto", "prospectos")}. ¿Cómo les doy seguimiento?`, [
      choice({
        id: "action",
        prompt: "Elige la acción de seguimiento",
        options: [
          { id: "una tarea para mañana", label: "Crear una tarea para mañana", detail: "Queda asignada a su asesor" },
          { id: "un recordatorio para pasado mañana", label: "Programar un recordatorio", detail: "Para pasado mañana" },
        ],
        replyTemplate: `Crea {id} de seguimiento para los prospectos sin respuesta de ${days} días: ${titles}`,
      }),
    ]);
  }
  const toolCalls: LlmToolCall[] = matched.slice(0, 4).map((o, i) => ({
    id: `demo_call_${history.length + i + 1}`,
    name: wantsTask ? "create_task" : "set_reminder",
    input: wantsTask
      ? {
          title: `Dar seguimiento a ${o.title}`,
          description: `Sin respuesta ni actividad desde hace ${plural(o.days_since_activity, "día", "días")}.`,
          due_date: new Date(now.getTime() + DAY_MS).toISOString(),
          ...(o.contact_id ? { contact_id: o.contact_id } : {}),
          opportunity_id: o.id,
          ...(o.assigned_to ? { assigned_to: o.assigned_to } : {}),
        }
      : {
          title: `Dar seguimiento a ${o.title}`,
          remind_at: new Date(now.getTime() + 2 * DAY_MS).toISOString(),
          ...(o.contact_id ? { contact_id: o.contact_id } : {}),
          opportunity_id: o.id,
        },
  }));
  return { text: "", toolCalls, stopReason: "tool_use" };
}

function reminderFlow(c: FlowCtx): LlmResponse {
  const { clean, history, now, pack } = c;
  const name = extractName(clean);
  if (history.length === 0) return call(history, "search_contact", name ? { query: name, limit: 5 } : { limit: 6 });
  const set = last(history, "set_reminder");
  if (set) {
    const s = special(set);
    if (s) return reply(s);
    const r = (set.result as { ok: true; data: { reminder?: Row } }).data.reminder ?? {};
    return reply(`Listo: programé "${String(r.title)}" para el ${formatInZone(String(r.due_date), pack.timezone)}.`);
  }
  const search = history.find((e) => e.name === "search_contact");
  if (!name) {
    return contactListReply(
      c,
      search,
      "Claro. Elige a quién le programo el recordatorio.",
      `¿Para qué ${lc(pack.labels.contact.singular)} es el recordatorio?`,
      "Programa un recordatorio de seguimiento para {label}",
      `Todavía no hay ${lc(pack.labels.contact.plural)} registrados.`,
    );
  }
  const step = resolveContact(c, name, (label) => `Programa un recordatorio de seguimiento para ${label}`, `Elige ${laEl(pack.labels.contact.singular)} correcto.`);
  if (step.response) return step.response;
  return call(history, "set_reminder", {
    title: `Dar seguimiento a ${String(step.contact.full_name)}`,
    remind_at: new Date(now.getTime() + 2 * DAY_MS).toISOString(),
    contact_id: step.contact.id,
  });
}

// Comportamiento original: "Dale seguimiento..." revisa y deja las tareas sin preguntar.
function legacyFlow(c: FlowCtx): LlmResponse {
  const { text, history, now } = c;
  // Con una ventana explicita ("48 horas", "2 dias") se buscan prospectos (lead/contactado) sin actividad en ese lapso
  // y se deja una tarea de recordatorio para el asesor de cada uno (hasta 3 por turno). Sin ventana: modo general (7 dias, una tarea).
  const hours = extractWindowHours(text);
  if (history.length === 0) {
    return hours !== undefined
      ? call(history, "find_stale_opportunities", { hours, stages: ["lead", "contacted"], limit: 10 })
      : call(history, "find_stale_opportunities", { days: 7 });
  }
  const tasks = history.filter((e) => e.name === "create_task");
  if (tasks.length > 0) {
    const pendings = tasks.map(special).filter((m): m is string => m !== null);
    const done = tasks.length - pendings.length;
    if (hours !== undefined) {
      const total = Number((last(history, "find_stale_opportunities")?.result as { data?: { count?: number } } | null | undefined)?.data?.count ?? tasks.length);
      const parts = [
        done > 0 ? `Creé ${done} tarea(s) de recordatorio para el asesor responsable.` : "",
        ...pendings,
        total > tasks.length ? `Quedan ${total - tasks.length} prospecto(s) más sin respuesta; pídeme revisarlos otra vez para continuar.` : "",
      ].filter(Boolean);
      return reply(parts.join(" "));
    }
    return reply(pendings[0] ?? "Creé la tarea de seguimiento y quedó registrada.");
  }
  const stale = last(history, "find_stale_opportunities");
  const s = stale ? special(stale) : null;
  if (s) return reply(s);
  const opps = staleOf(stale);
  if (opps.length === 0) {
    return reply(hours !== undefined ? `No hay prospectos sin respuesta en las últimas ${hours} horas. Todo al día.` : "No hay oportunidades sin actividad en los últimos 7 días. Todo al día.");
  }
  const rows = (dataOf<{ opportunities?: Row[] }>(stale)?.opportunities ?? []) as Row[];
  if (hours === undefined) {
    const o = rows[0];
    return call(history, "create_task", {
      title: `Dar seguimiento a ${String(o.title)}`,
      description: `Hay ${opps.length} oportunidad(es) sin actividad reciente.`,
      ...(typeof o.contact_id === "string" ? { contact_id: o.contact_id } : {}),
      ...(typeof o.id === "string" ? { opportunity_id: o.id } : {}),
    });
  }
  const toolCalls: LlmToolCall[] = rows.slice(0, 3).map((o, i) => ({
    id: `demo_call_${history.length + i + 1}`,
    name: "create_task",
    input: {
      title: `Dar seguimiento a ${String(o.title)}`,
      description: `Sin respuesta ni actividad desde hace ${Number(o.hours_since_activity ?? hours)} horas (límite de ${hours} horas).`,
      due_date: new Date(now.getTime() + DAY_MS).toISOString(),
      ...(typeof o.contact_id === "string" ? { contact_id: o.contact_id } : {}),
      ...(typeof o.id === "string" ? { opportunity_id: o.id } : {}),
      ...(typeof o.assigned_to === "string" ? { assigned_to: o.assigned_to } : {}),
    },
  }));
  return { text: "", toolCalls, stopReason: "tool_use" };
}

// =====================================================================================
// Analista
// =====================================================================================

function periodIn(text: string): number | undefined {
  const n = normalize(text);
  const d = /\b(\d{1,3})\s*dias?\b/.exec(n);
  if (d) return Number(d[1]);
  if (/\b(hoy|del dia|dia de hoy|diario)\b/.test(n)) return 1;
  if (/\bsemana/.test(n)) return 7;
  if (/\btrimestre/.test(n)) return 90;
  if (/\bmes\b/.test(n)) return 30;
  return undefined;
}

function periodCard(prompt: string) {
  return choice({
    id: "period",
    prompt,
    options: [
      { id: "1", label: "Hoy" },
      { id: "7", label: "Últimos 7 días" },
      { id: "30", label: "Últimos 30 días" },
      { id: "90", label: "Últimos 90 días" },
    ],
    replyTemplate: "Genera el reporte ejecutivo de {label}",
  });
}

export function analystFlow(c: FlowCtx): LlmResponse {
  const { clean, n, history } = c;
  const days = periodIn(clean);

  if (/(detenid|estancad|sin actividad|sin respuesta)/.test(n)) return staleFlow(c, days ?? 7);
  if (/(conversion|metrica|estadistica|indicador|kpi|ingreso|embudo|pipeline|cuantos)/.test(n) && !/(reporte|resumen|briefing|ejecutivo)/.test(n)) return metricsFlow(c, days ?? 30);

  if (history.length === 0) {
    if (days === undefined) return reply("Con gusto armo el resumen. ¿De qué periodo lo quieres?", [periodCard("Elige el periodo del reporte")]);
    return call(history, "generate_briefing", { days });
  }
  const b = last(history, "generate_briefing");
  const s = special(b);
  if (s) return reply(s);
  // El texto ya viene redactado de forma determinista por el Analista (cifras de la base): se entrega tal cual.
  const d = dataOf<{ summary?: string; period_days?: number }>(b);
  if (typeof d?.summary !== "string") return reply("No pude generar el briefing.");
  return reply(d.summary, [periodCard("¿Quieres verlo de otro periodo?")]);
}

function metricsFlow(c: FlowCtx, days: number): LlmResponse {
  const { history, pack } = c;
  if (history.length === 0) return call(history, "get_org_metrics", { days });
  const m = last(history, "get_org_metrics");
  const s = special(m);
  if (s) return reply(s);
  const d = dataOf<{
    period_days: number;
    contacts: { total: number; new_in_period: number };
    opportunities: { by_stage: Record<string, number>; open_value: number; won_in_period: { count: number; value: number } };
    bookings: { upcoming: number };
    tasks: { pending: number };
  }>(m);
  if (!d) return reply("No pude leer las métricas.");
  const by = d.opportunities.by_stage;
  const won = by.won ?? 0;
  const lost = by.lost ?? 0;
  const closed = won + lost;
  const rate = closed === 0 ? "sin cierres todavía" : `${Math.round((won / closed) * 1000) / 10}% (${won} ganados de ${closed} cerrados)`;
  const open = Object.entries(by)
    .filter(([stage]) => stage !== "won" && stage !== "lost")
    .map(([stage, count]) => `${stageLabel(stage)}: ${count}`)
    .join(" · ");
  return reply(
    [
      `Métricas de ${d.period_days === 1 ? "hoy" : `los últimos ${d.period_days} días`}`,
      `• ${pack.labels.contact.plural}: ${d.contacts.total} en total, ${d.contacts.new_in_period} nuevos en el periodo`,
      `• ${pack.labels.pipeline.plural} abiertos: ${open || "ninguno"}`,
      `• Valor abierto: ${money(d.opportunities.open_value)}`,
      `• Ganado en el periodo: ${money(d.opportunities.won_in_period.value)} (${d.opportunities.won_in_period.count})`,
      `• Conversión histórica: ${rate}`,
      `• ${pack.labels.booking.plural} próximas: ${d.bookings.upcoming} · Tareas pendientes: ${d.tasks.pending}`,
    ].join("\n"),
    [periodCard("¿Lo vemos de otro periodo?")],
  );
}

function staleFlow(c: FlowCtx, days: number): LlmResponse {
  const { history, pack } = c;
  if (history.length === 0) return call(history, "find_stale_opportunities", { days, limit: 10 });
  const stale = last(history, "find_stale_opportunities");
  const err = special(stale);
  if (err) return reply(err);
  const opps = staleOf(stale);
  if (opps.length === 0) return reply(`No hay ${lc(pack.labels.pipeline.plural)} detenidos en los últimos ${days} días. Todo se está moviendo.`);
  const lines = opps.slice(0, 6).map((o) => `• ${o.title}: ${plural(o.days_since_activity, "día", "días")} sin actividad · ${stageLabel(o.stage)} · ${money(o.value)}`);
  const total = opps.reduce((sum, o) => sum + o.value, 0);
  return reply(
    `Hay ${plural(opps.length, "oportunidad detenida", "oportunidades detenidas")} (${money(total)} en juego) en los últimos ${days} días:\n${lines.join("\n")}\nSi quieres darles seguimiento, pásate con el agente de Seguimiento.`,
  );
}
