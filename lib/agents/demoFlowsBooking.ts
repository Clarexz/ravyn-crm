// Flujos de demo del agente de Agenda: ver disponibilidad, elegir horario de una lista y agendar, reprogramar y cancelar.
// Todo lo que falta (horario, cliente, mesa o propiedad, cita) se resuelve con tarjetas de eleccion.
import {
  addDaysIso, call, callTools, catalogOf, choice, contactOptions, contactsOf, daysOf, explicitDate, extractName, extractPartySize, extractTime,
  itemOptions, laEl, lc, last, matchItems, reply, resolveContact, shortDate, slotOptions, slotTime, spreadSlots, special,
  targetDate, una, type CatalogItem, type FlowCtx, type Row, type Slot,
} from "@/lib/agents/demoKit";
import type { LlmResponse } from "@/lib/agents/llm";
import { formatInZone } from "@/lib/industry/time";

type Intent = "cancel" | "reschedule" | "availability" | "create";

function intentOf(n: string): Intent {
  if (/\bcancel/.test(n)) return "cancel";
  if (/\breprogram|\b(mueve|cambia|mover|cambiar) (la|el|las|los) (cita|reservacion|visita|reunion)/.test(n)) return "reschedule";
  if (/(disponib|horarios?|hueco|espacio libre|lugar libre|libres?)\b/.test(n) && !/\b(agenda|agendar|reserva|reservar|aparta|programa)\b/.test(n)) return "availability";
  return "create";
}

const nounOf = (c: FlowCtx) => c.pack.labels.booking;

// Arma la frase canonica de una reservacion; el propio flujo la vuelve a leer cuando el usuario elige una opcion.
type Spec = { name?: string; item?: string; party?: number; date?: string; time?: string };
function sentence(c: FlowCtx, s: Spec): string {
  return [
    `Agenda ${una(nounOf(c).singular)}`,
    s.name ? `para ${s.name}` : "",
    s.item ? `(${s.item})` : "",
    s.party ? `para ${s.party} personas` : "",
    s.date && s.time ? `el ${s.date} a las ${s.time}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const minutesFor = (party: number | undefined): number => (party !== undefined ? 90 : 30);

// Rango de fechas para listar disponibilidad: un dia, o la semana si el mensaje lo pide.
function rangeFor(c: FlowCtx): { from: string; to: string } {
  const from = targetDate(c.clean, c.now);
  return /\bsemana\b/.test(c.n) ? { from, to: addDaysIso(from, 4) } : { from, to: from };
}

export function bookingFlow(c: FlowCtx): LlmResponse {
  const intent = intentOf(c.n);
  if (intent === "cancel" || intent === "reschedule") return changeFlow(c, intent);
  return createFlow(c, intent === "availability");
}

// ---------- ver disponibilidad / agendar ----------

function createFlow(c: FlowCtx, infoOnly: boolean): LlmResponse {
  const { clean, history, now, pack } = c;
  const name = extractName(clean);
  const time = extractTime(clean);
  const booked = last(history, "create_booking");
  if (booked) {
    const s = special(booked);
    if (s) return reply(s);
    const b = (booked.result as { ok: true; data: { booking?: Row } }).data.booking ?? {};
    return reply(`Listo: agendé ${laEl(nounOf(c).singular)} para el ${formatInZone(String(b.scheduled_at), pack.timezone)}.`);
  }

  // Sin cliente: se muestran los horarios libres (o, si ya hay hora, la lista de clientes para elegir).
  if (!name) {
    if (time && history.length === 0) return call(history, "search_contact", { limit: 6 });
    if (time) {
      const search = history.find((e) => e.name === "search_contact");
      const err = special(search);
      if (err) return reply(err);
      const contacts = contactsOf(search);
      if (contacts.length === 0) return reply(`Todavía no hay ${lc(pack.labels.contact.plural)} registrados para agendar.`);
      const date = targetDate(clean, now);
      return reply(`Perfecto: ${shortDate(date)} a las ${time} h. ¿A nombre de quién ${lc(nounOf(c).singular) === "reservación" ? "la reservo" : "lo agendo"}?`, [
        choice({
          id: "contact",
          prompt: `Elige ${laEl(pack.labels.contact.singular)}`,
          options: contactOptions(contacts),
          replyTemplate: sentence(c, { name: "{label}", party: extractPartySize(clean), date, time }),
        }),
      ]);
    }
    return availabilityStep(c, infoOnly);
  }

  // Con cliente: flujo secuencial (buscar, revisar disponibilidad, agendar). La lista de mesas/propiedades solo
  // se consulta cuando ya viene una hora elegida desde las tarjetas.
  if (history.length === 0) {
    const search = { name: "search_contact", input: { query: name, limit: 5 } };
    return callTools(history, time ? [search, { name: "search_catalog", input: { limit: 10 } }] : [search]);
  }
  const step = resolveContact(c, name, (label) => sentence(c, { name: label, party: extractPartySize(clean), date: explicitDate(clean, now) ?? undefined, time }), `Elige ${laEl(pack.labels.contact.singular)} correcto.`);
  if (step.response) return step.response;
  const contact = step.contact;
  const contactName = String(contact.full_name);

  const items: CatalogItem[] = catalogOf(last(history, "search_catalog"));
  let item: CatalogItem | undefined;
  let party = extractPartySize(clean);
  if (items.length > 0) {
    const matches = matchItems(clean, items);
    if (matches.length === 1) {
      item = matches[0];
      // El nombre de la mesa trae su capacidad "(4 personas)": no es el tamaño del grupo.
      const stripped = clean.replace(item.name, " ");
      party = extractPartySize(stripped);
    }
  }

  const date = targetDate(clean, now);
  const minutes = minutesFor(party);
  const availability = last(history, "check_availability");
  if (!availability) return call(history, "check_availability", { date_from: date, date_to: date, duration_minutes: minutes });
  const err = special(availability);
  if (err) return reply(err);
  const slots = daysOf(availability).flatMap((d) => d.slots);
  const chosen = time ? slots.find((s) => slotTime(s) === time) : slots[0];
  if (!chosen) {
    if (slots.length === 0) return reply(`No hay espacios libres el ${shortDate(date)}. Dime otro día y reviso la agenda.`);
    return reply(`Ese horario no está libre el ${shortDate(date)}. Estos sí lo están:`, [slotCard(c, slots, { name: contactName, item: item?.name, party, minutes })]);
  }
  // En el flujo interactivo (hora elegida de la lista) las mesas o propiedades se eligen tras confirmar que el horario sigue libre.
  if (!item && items.length > 0 && time && (pack.id === "restaurant" || pack.id === "real_estate")) {
    const fit = party ? items.filter((i) => capacityOf(i.name) === null || (capacityOf(i.name) as number) >= party!) : items;
    const shown = fit.length > 0 ? fit : items;
    const noun = pack.labels.item.singular;
    return reply(`Casi listo, ${contactName}. ¿Qué ${lc(noun)} ${pack.id === "restaurant" ? "le aparto" : "le muestro"}?`, [
      choice({
        id: "item",
        prompt: `Elige ${laEl(noun)}`,
        options: itemOptions(shown),
        replyTemplate: sentence(c, { name: contactName, item: "{label}", party, date, time }),
      }),
    ]);
  }
  return callTools(history, [
    {
      name: "create_booking",
      input: {
        contact_id: contact.id,
        scheduled_at: chosen.start,
        duration_minutes: minutes,
        ...(item ? { item_id: item.id } : {}),
        ...(party !== undefined ? { party_size: party } : {}),
        notes: "Cita propuesta por el asistente",
      },
    },
  ]);
}

function capacityOf(name: string): number | null {
  const m = /\((\d+)\s*personas?\)/i.exec(name);
  return m ? Number(m[1]) : null;
}

function slotCard(c: FlowCtx, slots: Slot[], s: { name?: string; item?: string; party?: number; minutes?: number }) {
  return choice({
    id: "slot",
    prompt: "Elige un horario",
    options: slotOptions(spreadSlots([{ date: "", slots }]), s.minutes),
    replyTemplate: `${sentence(c, { name: s.name, item: s.item, party: s.party })} el {id}`,
  });
}

// Primer paso sin cliente ni hora: consulta los espacios libres y deja elegir uno.
function availabilityStep(c: FlowCtx, infoOnly: boolean): LlmResponse {
  const { clean, history, pack } = c;
  const party = extractPartySize(clean);
  const minutes = minutesFor(party);
  const range = rangeFor(c);
  const availability = last(history, "check_availability");
  if (!availability) return call(history, "check_availability", { date_from: range.from, date_to: range.to, duration_minutes: minutes });
  const err = special(availability);
  if (err) return reply(err);
  const days = daysOf(availability);
  const picked = spreadSlots(days, 6);
  const noun = lc(nounOf(c).plural);
  if (picked.length === 0) {
    return reply(`No hay espacios libres ${range.from === range.to ? `el ${shortDate(range.from)}` : `del ${shortDate(range.from)} al ${shortDate(range.to)}`}. ¿Reviso otra fecha?`);
  }
  const lines = days
    .filter((d) => d.slots.length > 0)
    .map((d) => `• ${shortDate(d.date)}: ${d.slots.length} horarios libres (de ${slotTime(d.slots[0])} a ${slotTime(d.slots[d.slots.length - 1])} h)`);
  const intro = infoOnly ? `Esta es la disponibilidad para ${noun}:` : `Revisé la agenda. Esta es la disponibilidad para ${noun}:`;
  return reply(`${intro}\n${lines.join("\n")}\nElige un horario y sigo con ${laEl(pack.labels.contact.singular)}.`, [
    choice({
      id: "slot",
      prompt: "Elige un horario",
      options: slotOptions(picked, minutes),
      replyTemplate: `${sentence(c, { party })} el {id}`,
    }),
  ]);
}

// ---------- cancelar / reprogramar ----------

function changeFlow(c: FlowCtx, intent: "cancel" | "reschedule"): LlmResponse {
  const { clean, history, now, pack } = c;
  const name = extractName(clean);
  const noun = nounOf(c);
  const verb = intent === "cancel" ? "Cancela" : "Reprograma";

  if (history.length === 0) {
    return call(history, "search_contact", name ? { query: name, limit: 5 } : { has: "booking", limit: 6 });
  }
  const cancelled = last(history, "cancel_booking");
  if (cancelled) return reply(special(cancelled) ?? `Listo: cancelé ${laEl(noun.singular)} y quedó registrado en el historial.`);
  const moved = last(history, "reschedule_booking");
  if (moved) {
    const s = special(moved);
    if (s) return reply(s);
    const b = (moved.result as { ok: true; data: { booking?: Row } }).data.booking ?? {};
    return reply(`Listo: reprogramé ${laEl(noun.singular)} para el ${formatInZone(String(b.scheduled_at), pack.timezone)}.`);
  }

  const search = history.find((e) => e.name === "search_contact");
  if (!name) {
    const err = special(search);
    if (err) return reply(err);
    const contacts = contactsOf(search);
    if (contacts.length === 0) return reply(`No hay ${lc(noun.plural)} próximas que ${intent === "cancel" ? "cancelar" : "reprogramar"}.`);
    return reply(`Estas ${lc(noun.plural)} están próximas. Elige ${laEl(pack.labels.contact.singular)}:`, [
      choice({
        id: "contact",
        prompt: `¿De qué ${lc(pack.labels.contact.singular)} es ${laEl(noun.singular)}?`,
        options: contacts.map((ct) => {
          const next = (ct.upcoming_bookings as Row[] | undefined)?.[0];
          return { id: String(ct.id), label: String(ct.full_name), detail: next ? `Próxima: ${formatInZone(String(next.scheduled_at), pack.timezone)}` : undefined };
        }),
        replyTemplate: `${verb} ${laEl(noun.singular)} de {label}`,
      }),
    ]);
  }

  const step = resolveContact(c, name, (label) => `${verb} ${laEl(noun.singular)} de ${label}`, `Elige ${laEl(pack.labels.contact.singular)} correcto.`);
  if (step.response) return step.response;
  const contact = step.contact;
  const contactName = String(contact.full_name);
  const upcoming = (contact.upcoming_bookings as Row[] | undefined) ?? [];
  const target = upcoming[0];
  if (!target) return reply(`${contactName} no tiene ${lc(noun.plural)} próximas que ${intent === "cancel" ? "cancelar" : "reprogramar"}.`);
  if (intent === "cancel") return call(history, "cancel_booking", { booking_id: target.id, reason: "Cancelación solicitada por mensaje" });

  const date = explicitDate(clean, now);
  const time = extractTime(clean);
  const availability = last(history, "check_availability");
  if (!availability) {
    const from = date ?? targetDate(clean, now);
    return call(history, "check_availability", {
      date_from: from,
      date_to: date ? from : addDaysIso(from, 4),
      duration_minutes: Number(target.duration_minutes) || 30,
    });
  }
  const err = special(availability);
  if (err) return reply(err);
  const days = daysOf(availability);
  const slots = days.flatMap((d) => d.slots);
  if (!date) {
    const picked = spreadSlots(days, 6);
    if (picked.length === 0) return reply(`No hay espacios libres en los próximos días para reprogramar ${laEl(noun.singular)}. Indica otra fecha.`);
    return reply(`${contactName} tiene ${laEl(noun.singular)} el ${formatInZone(String(target.scheduled_at), pack.timezone)}. ¿Para cuándo la muevo?`, [
      choice({
        id: "slot",
        prompt: "Elige el nuevo horario",
        options: slotOptions(picked, Number(target.duration_minutes) || 30),
        replyTemplate: `Reprograma ${laEl(noun.singular)} de ${contactName} para el {id}`,
      }),
    ]);
  }
  const chosen = time ? slots.find((s) => slotTime(s) === time) : slots[0];
  if (!chosen) {
    if (slots.length === 0) return reply(`No hay espacios libres el ${shortDate(date)} para reprogramar ${laEl(noun.singular)}. Indica otro día.`);
    return reply(`Ese horario no está libre. Estos sí lo están el ${shortDate(date)}:`, [
      choice({
        id: "slot",
        prompt: "Elige el nuevo horario",
        options: slotOptions(spreadSlots([{ date, slots }], 6)),
        replyTemplate: `Reprograma ${laEl(noun.singular)} de ${contactName} para el {id}`,
      }),
    ]);
  }
  return call(history, "reschedule_booking", { booking_id: target.id, new_scheduled_at: chosen.start });
}
