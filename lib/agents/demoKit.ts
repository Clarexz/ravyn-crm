// Utilidades compartidas por los flujos del LLM de demo (D-08): lectura del historial de herramientas,
// extractores de datos del mensaje y constructores de respuestas con tarjetas de eleccion.
// Todo es determinista y puro: la misma conversacion produce siempre las mismas llamadas.
import { encodeCards, type ChatCard, type ChoiceCard, type ChoiceOption } from "@/lib/agents/chatCards";
import type { LlmMessage, LlmResponse, LlmToolCall } from "@/lib/agents/llm";
import type { ToolResult } from "@/lib/agents/types";
import { packFor, type IndustryPack } from "@/lib/industry/packs";

export type Entry = { name: string; input: unknown; result: ToolResult | null };
export type Row = Record<string, unknown>;

export const DAY_MS = 86_400_000;

export function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function collectHistory(messages: LlmMessage[]): Entry[] {
  const entries: Entry[] = [];
  const byId = new Map<string, Entry>();
  for (const m of messages) {
    if (m.role === "assistant") {
      for (const c of m.toolCalls) {
        const e: Entry = { name: c.name, input: c.input, result: null };
        entries.push(e);
        byId.set(c.id, e);
      }
    } else if (m.role === "tool") {
      for (const r of m.results) {
        const e = byId.get(r.id);
        if (!e) continue;
        try {
          e.result = JSON.parse(r.content) as ToolResult;
        } catch {
          e.result = { ok: false, error: { code: "EXECUTION_FAILED", message: "Resultado ilegible" } };
        }
      }
    }
  }
  return entries;
}

// ---------- respuestas ----------

export function reply(text: string, cards: ChatCard[] = []): LlmResponse {
  return { text: cards.length > 0 ? `${text}\n${encodeCards(cards)}` : text, toolCalls: [], stopReason: "end_turn" };
}

export type PlannedCall = { name: string; input: unknown };

// Una o varias herramientas en el mismo turno (el runtime ejecuta hasta MAX_TOOLS_PER_TURN).
export function callTools(history: Entry[], planned: PlannedCall[]): LlmResponse {
  const toolCalls: LlmToolCall[] = planned.map((p, i) => ({ id: `demo_call_${history.length + i + 1}`, name: p.name, input: p.input }));
  return { text: "", toolCalls, stopReason: "tool_use" };
}

export const call = (history: Entry[], name: string, input: unknown): LlmResponse => callTools(history, [{ name, input }]);

export function last(history: Entry[], name: string): Entry | undefined {
  return [...history].reverse().find((e) => e.name === name);
}

export function dataOf<T = Row>(entry: Entry | undefined): T | null {
  return entry?.result && entry.result.ok ? (entry.result.data as T) : null;
}

export const money = (n: unknown): string => `$${Number(n ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

// Error de herramienta o accion en espera de aprobacion: devuelve la redaccion adecuada.
export function special(entry: Entry | undefined): string | null {
  if (!entry) return null;
  const r = entry.result;
  if (!r) return "No obtuve respuesta de la herramienta. Intenta de nuevo.";
  if (!r.ok) return `No pude completar la acción: ${r.error.message}`;
  const d = r.data as Row | null;
  if (d && d.status === "pending_approval") {
    return `La acción quedó en espera de aprobación: ${String(d.summary)}`;
  }
  return null;
}

// ---------- extractores del mensaje ----------

// Lo que va entre comillas (titulos, notas) no se interpreta como nombre ni como cifra.
export const stripQuoted = (text: string): string => text.replace(/"[^"]*"/g, " ");
export const quotedIn = (text: string): string | null => /"([^"]+)"/.exec(text)?.[1] ?? null;

const NAME_WORD = "[A-ZÁÉÍÓÚÑ][\\p{L}'-]+";
const NAME_SEQ = `${NAME_WORD}(?:\\s+${NAME_WORD}){0,2}`;
const STOP_NAMES = new Set(["MXN", "Hola", "Quiero", "Necesito", "Por", "Dale", "Agenda", "Agendar", "Cotiza", "Registra", "Busca", "Reserva", "Programa", "Cancela", "Reprograma", "Mueve", "Genera", "Crea", "Muestra", "Dame", "Hoy", "Mañana"]);

// Prefijos fuertes ("para", "cliente"...) nombran a la persona; los debiles ("de", "a", "con") suelen
// ir seguidos de un servicio ("cotizacion de Blanqueamiento"). Se prefiere el fuerte y la ultima coincidencia.
function lastMatch(text: string, prefixes: string): string | null {
  const re = new RegExp(`\\b(?:${prefixes})\\s+(${NAME_SEQ})`, "gu");
  const all = Array.from(text.matchAll(re));
  return all.length > 0 ? all[all.length - 1][1] : null;
}

export function extractName(rawText: string): string | null {
  const text = stripQuoted(rawText);
  const candidate =
    lastMatch(text, "para|cliente|paciente|comensal|prospecto|contacto|llamado|llamada|nombre de") ??
    lastMatch(text, "a|de|con") ??
    firstCapitalizedAfterStart(text);
  if (!candidate) return null;
  const words = candidate.split(/\s+/).filter((w) => !STOP_NAMES.has(w));
  return words.length > 0 ? words.join(" ") : null;
}

function firstCapitalizedAfterStart(text: string): string | null {
  const tokens = text.split(/(\s+)/);
  let offset = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    offset += t.length;
    if (i === 0) continue;
    if (new RegExp(`^${NAME_WORD}$`, "u").test(t.replace(/[.,;:!?]+$/, ""))) {
      const m = new RegExp(`^(${NAME_SEQ})`, "u").exec(text.slice(offset - t.length));
      if (m) return m[1];
    }
  }
  return null;
}

export function extractPercent(text: string): number | undefined {
  const m = /(\d{1,3}(?:[.,]\d+)?)\s*(?:%|por ciento)/i.exec(text);
  if (!m) return undefined;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : undefined;
}

// "grupo de 12", "para 12 personas", "12 comensales": numero de personas de una reservacion.
export function extractPartySize(text: string): number | undefined {
  const n = normalize(text);
  const m =
    /\b(\d{1,3})\s*(?:personas|comensales|invitados|asistentes|lugares|pax)\b/.exec(n) ??
    /\b(?:grupo|mesa|reservacion|reserva)\s+(?:de|para)\s+(\d{1,3})\b/.exec(n);
  if (!m) return undefined;
  const v = Number(m[1]);
  return Number.isInteger(v) && v >= 1 && v <= 500 ? v : undefined;
}

// "48 horas", "2 dias": ventana de inactividad pedida de forma explicita, en horas.
export function extractWindowHours(text: string): number | undefined {
  const n = normalize(text);
  const h = /\b(\d{1,4})\s*(?:horas|hrs|h)\b/.exec(n);
  if (h) return Number(h[1]);
  const d = /\b(\d{1,3})\s*dias?\b/.exec(n);
  return d ? Number(d[1]) * 24 : undefined;
}

export function extractAmount(text: string): number | undefined {
  const m = /\$\s?(\d[\d,]*(?:\.\d+)?)/.exec(text);
  if (!m) return undefined;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : undefined;
}

// "a las 10:30", "10:30", "4 pm": hora local HH:MM.
export function extractTime(text: string): string | undefined {
  const n = normalize(text);
  const ampm = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(n);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[3] === "pm") h += 12;
    return `${String(h).padStart(2, "0")}:${ampm[2] ?? "00"}`;
  }
  const m = /\ba las (\d{1,2})(?::(\d{2}))?\b/.exec(n) ?? /\b(\d{1,2}):(\d{2})\b/.exec(n);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  return h <= 23 && min <= 59 ? `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}` : undefined;
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
export const WEEKDAY_ES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const MONTH_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const isoOf = (d: Date): string => d.toISOString().slice(0, 10);

// Fecha pedida en el mensaje (ISO, hoy, manana, pasado manana o dia de la semana), o null si no hay ninguna.
export function explicitDate(text: string, now: Date): string | null {
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
  if (iso) return iso[1];
  const n = normalize(text);
  if (/\bpasado manana\b/.test(n)) return isoOf(new Date(now.getTime() + 2 * DAY_MS));
  if (/\bmanana\b/.test(n)) return isoOf(new Date(now.getTime() + DAY_MS));
  if (/\bhoy\b/.test(n)) return isoOf(now);
  for (let i = 0; i < WEEKDAYS.length; i += 1) {
    if (new RegExp(`\\b${WEEKDAYS[i]}\\b`).test(n)) {
      const ahead = ((i - now.getUTCDay() + 7) % 7) || 7;
      return isoOf(new Date(now.getTime() + ahead * DAY_MS));
    }
  }
  return null;
}

export function targetDate(text: string, now: Date): string {
  return explicitDate(text, now) ?? isoOf(new Date(now.getTime() + DAY_MS));
}

export const addDaysIso = (iso: string, days: number): string => isoOf(new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS));

// "jue 16 oct" a partir de una fecha ISO local.
export function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${WEEKDAY_ES[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_ES[d.getUTCMonth()]}`;
}

// ---------- industria ----------

export function packFromSystem(system: string): IndustryPack {
  const m = /\(industria:\s*([a-z_]+)\)/.exec(system);
  return packFor(m ? m[1] : "general");
}

export function nowFromSystem(system: string): Date {
  const m = /\(UTC\):\s*(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/.exec(system);
  const d = m ? new Date(m[1]) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export const lc = (s: string): string => s.toLowerCase();

// Genero gramatical de los sustantivos de los paquetes ("una cita", "un paciente").
const FEMININE = new Set(["cita", "reservación", "visita", "reunión", "oferta", "cotización", "propiedad", "mesa", "operación", "oportunidad", "tarea"]);
export function una(singular: string): string {
  const w = lc(singular);
  return `${FEMININE.has(w) ? "una" : "un"} ${w}`;
}
export function laEl(singular: string): string {
  const w = lc(singular);
  return `${FEMININE.has(w) ? "la" : "el"} ${w}`;
}

// ---------- tarjetas ----------

export function contactOptions(contacts: Row[]): ChoiceOption[] {
  return contacts.map((c) => ({
    id: String(c.id),
    label: String(c.full_name),
    detail: [c.phone, c.email, c.company_name].find((v) => typeof v === "string" && v.length > 0) as string | undefined,
  }));
}

export function choice(card: Omit<ChoiceCard, "kind">): ChatCard {
  return { kind: "choice", ...card };
}

// ---------- contexto de un flujo ----------

export type FlowCtx = { text: string; clean: string; n: string; history: Entry[]; now: Date; pack: IndustryPack };

export function makeCtx(text: string, history: Entry[], now: Date, pack: IndustryPack): FlowCtx {
  const clean = stripQuoted(text);
  return { text, clean, n: normalize(clean), history, now, pack };
}

export const contactsOf = (entry: Entry | undefined): Row[] => dataOf<{ contacts?: Row[] }>(entry)?.contacts ?? [];
export const trimEnd = (text: string): string => text.trim().replace(/[\s.!?¿]+$/, "");

const tokensOf = (s: string): string[] => normalize(s).split(/[^a-z0-9ñ]+/).filter(Boolean);

// Resuelve al contacto nombrado a partir de search_contact. Si la busqueda exacta no encuentra a nadie, pide una
// lista de los mas recientes y compara sin acentos (el usuario puede escribir "Maria Lopez" por "María López").
export type ContactStep = { contact: Row; response?: undefined } | { contact?: undefined; response: LlmResponse };

export function resolveContact(c: FlowCtx, name: string, template: (label: string) => string, prompt: string): ContactStep {
  const searches = c.history.filter((e) => e.name === "search_contact");
  const first = searches[0];
  const err = special(first);
  if (err) return { response: reply(err) };
  let pool = contactsOf(first);
  if (pool.length === 0) {
    if (searches.length < 2) return { response: call(c.history, "search_contact", { limit: 20 }) };
    const wanted = tokensOf(name);
    pool = contactsOf(searches[1]).filter((ct) => {
      const have = normalize(String(ct.full_name));
      return wanted.length > 0 && wanted.every((t) => have.includes(t));
    });
  }
  const plural = lc(c.pack.labels.contact.plural);
  if (pool.length === 0) {
    return { response: reply(`No encontré a "${name}" entre tus ${plural}. Puedo darlo de alta si me compartes su teléfono o correo.`) };
  }
  const exact = pool.filter((ct) => normalize(String(ct.full_name)) === normalize(name));
  if (exact.length === 1) return { contact: exact[0] };
  if (pool.length === 1) return { contact: pool[0] };
  return {
    response: reply(`Encontré varios ${plural} que coinciden con "${name}". ${prompt}`, [
      choice({ id: "contact", prompt, options: contactOptions(pool), replyTemplate: template("{label}") }),
    ]),
  };
}

// Lista de contactos recientes como tarjeta (cuando el mensaje no nombra a nadie).
export function contactListReply(c: FlowCtx, entry: Entry | undefined, intro: string, prompt: string, template: string, empty: string): LlmResponse {
  const err = special(entry);
  if (err) return reply(err);
  const contacts = contactsOf(entry);
  if (contacts.length === 0) return reply(empty);
  return reply(intro, [choice({ id: "contact", prompt, options: contactOptions(contacts), replyTemplate: template })]);
}

// ---------- catalogo ----------

export type CatalogItem = { id: string; name: string; price: number; description?: string };

export function catalogOf(entry: Entry | undefined): CatalogItem[] {
  const items = dataOf<{ items?: Row[] }>(entry)?.items ?? [];
  return items.map((i) => ({ id: String(i.id), name: String(i.name), price: Number(i.price ?? 0), description: typeof i.description === "string" ? i.description : undefined }));
}

const GENERIC_TOKENS = new Set(["personas", "persona", "dental", "general", "mensual", "completo", "privado"]);

// Items del catalogo que el mensaje menciona: primero por nombre completo; si no, por palabras distintivas.
export function matchItems(text: string, items: CatalogItem[]): CatalogItem[] {
  const n = normalize(text);
  const full = items.filter((i) => n.includes(normalize(i.name)));
  if (full.length > 0) return full;
  return items.filter((i) => tokensOf(i.name).some((t) => t.length >= 7 && !GENERIC_TOKENS.has(t) && n.includes(t)));
}

export function itemOptions(items: CatalogItem[]): ChoiceOption[] {
  return items.map((i) => ({ id: i.id, label: i.name, detail: i.price > 0 ? money(i.price) : "Sin costo" }));
}

// ---------- horarios ----------

export type Slot = { start: string; end: string; start_local: string };
export type SlotDay = { date: string; slots: Slot[] };

export function daysOf(entry: Entry | undefined): SlotDay[] {
  return dataOf<{ days?: SlotDay[] }>(entry)?.days ?? [];
}

export const slotDate = (s: Slot): string => s.start_local.slice(0, 10);
export const slotTime = (s: Slot): string => s.start_local.slice(11, 16);

// Hasta `max` horarios repartidos: de cada dia el primero y el de la mitad de la jornada, y luego se completa.
export function spreadSlots(days: SlotDay[], max = 6): Slot[] {
  const picked: Slot[] = [];
  const open = days.filter((d) => d.slots.length > 0);
  const perDay = open.length >= 3 ? 2 : open.length === 2 ? 3 : max;
  for (const d of open) {
    const n = Math.min(perDay, d.slots.length);
    for (let k = 0; k < n; k += 1) {
      picked.push(d.slots[n === 1 ? 0 : Math.floor((k * (d.slots.length - 1)) / (n - 1))]);
    }
  }
  return picked.slice(0, max);
}

export function slotOptions(slots: Slot[], minutes?: number): ChoiceOption[] {
  return slots.map((s) => ({
    id: `${slotDate(s)} a las ${slotTime(s)}`,
    label: `${shortDate(slotDate(s))}, ${slotTime(s)} h`,
    ...(minutes ? { detail: `${minutes} min` } : {}),
  }));
}
