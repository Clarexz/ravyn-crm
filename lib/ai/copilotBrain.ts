/**
 * "Cerebro" simulado del Copiloto de Ravyn.
 *
 * No hay LLM real: un enrutador de intenciones decide qué agente responde,
 * consulta datos reales del CRM cuando están disponibles (agenda, pacientes,
 * servicios) y arma la respuesta. Si la API no responde, usa datos de demo.
 */

import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { es } from "date-fns/locale";
import agentsConfig from "@/agents.config.json";
import { getDashboardSnapshot, type CopilotPayload } from "@/lib/ai/copilotBus";
import { hashScore } from "@/lib/ai/routeContext";
import {
  createAppointment,
  createPatient,
  fetchDay,
  fetchPatientAppointments,
  fetchServices,
  searchPatients,
  ymd,
  type DayAppointment,
  type PatientLite,
} from "@/lib/ai/copilotData";

/* ───────────────────────── Tipos ───────────────────────── */

export interface CopilotAction {
  label: string;
  toast?: string;
  prompt?: string;
  href?: string;
  payload?: CopilotPayload;
}

export interface BookingDraft {
  patientName: string;
  patientId?: string;
  isNewPatient: boolean;
  date: string; // yyyy-MM-dd
  time: string; // HH:mm
  service: string;
  duration: number;
  availability: "libre" | "ajustada" | "sin-datos";
  note?: string;
}

export interface Reply {
  steps: string[];
  answer: string;
  actions?: CopilotAction[];
  followUps?: string[];
  booking?: BookingDraft;
  /** Datos parciales de una cita mientras esperamos el nombre del paciente. */
  awaiting?: PartialBooking | null;
  /** El usuario confirmó o canceló por texto la cita pendiente. */
  confirmBooking?: boolean;
  cancelBooking?: boolean;
}

export interface PartialBooking {
  patientName?: string;
  date?: string;
  time?: string;
  service?: string;
}

export interface BrainContext {
  pathname: string;
  payload?: CopilotPayload;
  pendingBooking: BookingDraft | null;
  awaitingBooking: PartialBooking | null;
}

/* ───────────────────────── Utilidades ───────────────────────── */

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

const titleCase = (s: string) =>
  s
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

const money = (n: number) => `$${Math.round(n).toLocaleString("es-MX")} MXN`;

const dateFromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const longDate = (s: string) => format(dateFromYmd(s), "EEEE d 'de' MMMM", { locale: es });

const hhmm = (iso: string) => format(new Date(iso), "HH:mm");

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const rotation = new Map<string, number>();
/** Devuelve variantes en rotación para no repetir la misma respuesta. */
function variant<T>(key: string, list: T[]): T {
  const i = rotation.get(key) ?? Math.floor(Math.random() * list.length);
  rotation.set(key, (i + 1) % list.length);
  return list[i % list.length];
}

const AGENT_NAMES: Record<string, string> = Object.fromEntries(
  agentsConfig.agents.map((a) => [a.id, a.name])
);

const STATUS_LABEL: Record<string, string> = {
  pending: "por confirmar",
  confirmed: "confirmada",
  completed: "completada",
  cancelled: "cancelada",
  no_show: "no asistió",
};

const OPEN_MIN = 9 * 60;
const CLOSE_MIN = 19 * 60;

/* ───────────────────────── Servicios conocidos ───────────────────────── */

const SERVICE_KEYWORDS: { keys: string[]; name: string; duration: number }[] = [
  { keys: ["limpieza", "profilaxis"], name: "Limpieza dental", duration: 45 },
  { keys: ["blanqueamiento", "blanquear"], name: "Blanqueamiento dental", duration: 60 },
  { keys: ["ortodoncia", "brackets", "frenos"], name: "Ortodoncia", duration: 45 },
  { keys: ["alineador", "alineadores"], name: "Alineadores invisibles", duration: 45 },
  { keys: ["endodoncia", "conducto", "nervio"], name: "Endodoncia", duration: 90 },
  { keys: ["resina", "caries", "empaste"], name: "Resina", duration: 45 },
  { keys: ["extraccion", "sacar", "muela del juicio"], name: "Extracción", duration: 60 },
  { keys: ["implante", "implantes"], name: "Valoración de implante", duration: 60 },
  { keys: ["corona", "coronas"], name: "Corona dental", duration: 60 },
  { keys: ["valoracion", "revision", "chequeo", "consulta", "diagnostico"], name: "Consulta de valoración", duration: 30 },
];

function parseService(q: string) {
  return SERVICE_KEYWORDS.find((s) => s.keys.some((k) => q.includes(k)));
}

/* ───────────────────────── Fechas y horas ───────────────────────── */

const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function parseDate(q: string): string | undefined {
  const today = startOfDay(new Date());
  const t = q.replace(/\b(en|por|de) la manana\b/g, " ");
  if (/\bpasado manana\b/.test(t)) return ymd(addDays(today, 2));
  if (/\bmanana\b/.test(t)) return ymd(addDays(today, 1));
  if (/\bhoy\b/.test(t)) return ymd(today);

  const wd = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (wd >= 0) {
    let diff = (wd - today.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    if (/\b(proximo|siguiente|que viene)\b/.test(t) && diff < 7 && /semana/.test(t)) diff += 7;
    return ymd(addDays(today, diff));
  }

  const dm = t.match(/\b(\d{1,2})\s+de\s+([a-z]+)/);
  if (dm) {
    const m = MONTHS.indexOf(dm[2]);
    if (m >= 0) {
      let d = new Date(today.getFullYear(), m, Number(dm[1]));
      if (d < today) d = new Date(today.getFullYear() + 1, m, Number(dm[1]));
      return ymd(d);
    }
  }
  const slash = t.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (slash) {
    let d = new Date(today.getFullYear(), Number(slash[2]) - 1, Number(slash[1]));
    if (d < today) d = new Date(today.getFullYear() + 1, Number(slash[2]) - 1, Number(slash[1]));
    return ymd(d);
  }
  const el = t.match(/\bel (dia )?(\d{1,2})\b(?!\s*(:|am|pm|hrs|h\b))/);
  if (el) {
    const n = Number(el[2]);
    if (n >= 1 && n <= 31) {
      let d = new Date(today.getFullYear(), today.getMonth(), n);
      if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, n);
      return ymd(d);
    }
  }
  return undefined;
}

function parseTime(q: string): string | undefined {
  const fix = (h: number, m: number, suffix?: string) => {
    if (suffix && /pm|tarde|noche/.test(suffix) && h < 12) h += 12;
    if (suffix && /am|manana/.test(suffix) && h === 12) h = 0;
    if (!suffix && h >= 1 && h <= 7) h += 12; // horario de clínica
    if (h > 23 || m > 59) return undefined;
    return fromMin(h * 60 + m);
  };
  const sfx = "(am|pm|a\\.?m\\.?|p\\.?m\\.?|de la tarde|de la noche|de la manana)?";
  const a = q.match(new RegExp(`\\ba las? (\\d{1,2})(?::(\\d{2}))?\\s*(?:hrs?|h)?\\s*${sfx}`));
  if (a) return fix(Number(a[1]), Number(a[2] ?? 0), a[3]);
  const b = q.match(new RegExp(`\\b(\\d{1,2}):(\\d{2})\\s*${sfx}`));
  if (b) return fix(Number(b[1]), Number(b[2]), b[3]);
  const c = q.match(/\b(\d{1,2})\s*(am|pm)\b/);
  if (c) return fix(Number(c[1]), 0, c[2]);
  if (/\bmediodia\b/.test(q)) return "12:00";
  if (/\b(en|por) la manana\b|\btemprano\b/.test(q)) return "10:00";
  if (/\b(en|por) la tarde\b/.test(q)) return "16:00";
  return undefined;
}

/* ───────────────────────── Nombres de pacientes ───────────────────────── */

const NAME_STOP = new Set([
  "manana", "hoy", "pasado", "el", "la", "los", "las", "a", "al", "de", "del", "en", "por", "con", "para",
  "que", "y", "una", "un", "cita", "consulta", "este", "esta", "proximo", "proxima", "siguiente", "semana",
  "porfa", "favor", "tarde", "noche", "temprano", "dia", "mismo", "su", "sus", "mi", "nueva", "nuevo",
  "paciente", "pacientes", "citas", "inactivos", "todos", "agenda", "agendar", "hora", "horario", "turno", "cuando", "puedes", "podrias", "quiero",
  ...WEEKDAYS,
  ...SERVICE_KEYWORDS.flatMap((s) => s.keys.flatMap((k) => k.split(" "))),
]);

const NAME_TRIGGERS = new Set(["para", "a", "de", "es", "paciente", "busca", "buscar", "sobre", "llama"]);

/** Extrae un nombre de paciente después de "para", "a", "de"… */
export function extractName(raw: string, triggers = NAME_TRIGGERS): string | undefined {
  const tokens = raw.replace(/[¿?¡!.,;:"“”]/g, " ").split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    if (!triggers.has(norm(tokens[i]))) continue;
    const picked: string[] = [];
    let j = i + 1;
    // saltar artículos/tratamientos: "para la señora", "para el paciente"
    while (j < tokens.length && /^(el|la|sr|sra|senor|senora|paciente|don|dona|doctor|dr|dra)$/.test(norm(tokens[j]))) j++;
    for (; j < tokens.length && picked.length < 4; j++) {
      const n = norm(tokens[j]);
      if (NAME_STOP.has(n) || /\d/.test(n) || n.length < 2) break;
      picked.push(tokens[j]);
    }
    if (picked.length) return titleCase(picked.join(" "));
  }
  return undefined;
}

/* ───────────────────────── Agenda y disponibilidad ───────────────────────── */

type Busy = { start: number; end: number };

function busyFrom(appts: DayAppointment[]): Busy[] {
  return appts
    .filter((a) => a.status !== "cancelled")
    .map((a) => {
      const d = new Date(a.scheduled_at);
      const start = d.getHours() * 60 + d.getMinutes();
      return { start, end: start + (a.duration_minutes || 30) };
    })
    .sort((x, y) => x.start - y.start);
}

function minStartFor(dateStr: string) {
  const now = new Date();
  if (!isSameDay(dateFromYmd(dateStr), now)) return OPEN_MIN;
  const m = now.getHours() * 60 + now.getMinutes() + 60;
  return Math.max(OPEN_MIN, Math.ceil(m / 30) * 30);
}

function isFree(busy: Busy[], start: number, dur: number) {
  return !busy.some((b) => start < b.end && start + dur > b.start);
}

function firstFree(busy: Busy[], dur: number, from: number) {
  for (let s = from; s + dur <= CLOSE_MIN; s += 30) if (isFree(busy, s, dur)) return s;
  return null;
}

function gaps(busy: Busy[], from: number, minLen = 60) {
  const out: string[] = [];
  let cursor = from;
  for (const b of busy) {
    if (b.end <= cursor) continue;
    if (b.start - cursor >= minLen) out.push(`${fromMin(cursor)}–${fromMin(Math.min(b.start, CLOSE_MIN))}`);
    cursor = Math.max(cursor, b.end);
  }
  if (CLOSE_MIN - cursor >= minLen) out.push(`${fromMin(cursor)}–${fromMin(CLOSE_MIN)}`);
  return out;
}

/* ───────────────────────── Citas desde el chat ───────────────────────── */

function defaultDate() {
  let d = addDays(startOfDay(new Date()), 1);
  if (d.getDay() === 0) d = addDays(d, 1);
  return ymd(d);
}

async function buildDraft(p: PartialBooking & { patientName: string }): Promise<BookingDraft> {
  const svc = SERVICE_KEYWORDS.find((s) => s.name === p.service) ?? SERVICE_KEYWORDS[SERVICE_KEYWORDS.length - 1];
  let date = p.date ?? defaultDate();
  if (dateFromYmd(date).getDay() === 0) date = ymd(addDays(dateFromYmd(date), 1));

  const [day, patients] = await Promise.all([fetchDay(dateFromYmd(date)), searchPatients(p.patientName)]);

  // Paciente
  let patient: PatientLite | undefined;
  if (patients && patients.length) {
    const want = norm(p.patientName).split(" ");
    patient = patients.find((x) => want.every((w) => norm(x.full_name).includes(w))) ?? patients[0];
  }

  // Horario
  const busy = day ? busyFrom(day) : [];
  const from = minStartFor(date);
  let time = p.time;
  let availability: BookingDraft["availability"] = day ? "libre" : "sin-datos";
  let note: string | undefined;
  if (time) {
    const t = toMin(time);
    if (t < from || t + svc.duration > CLOSE_MIN || !isFree(busy, t, svc.duration)) {
      const alt = firstFree(busy, svc.duration, Math.max(from, Math.min(t, CLOSE_MIN - svc.duration)))
        ?? firstFree(busy, svc.duration, from);
      if (alt !== null) {
        note = t < from
          ? `Las ${time} ya no están disponibles; propuse las ${fromMin(alt)}.`
          : `Las ${time} están ocupadas; propuse el siguiente espacio libre (${fromMin(alt)}).`;
        time = fromMin(alt);
        availability = "ajustada";
      }
    }
  } else {
    const s = firstFree(busy, svc.duration, Math.max(from, 10 * 60)) ?? firstFree(busy, svc.duration, from);
    time = fromMin(s ?? 10 * 60);
  }

  return {
    patientName: patient?.full_name ?? p.patientName,
    patientId: patient?.id,
    isNewPatient: !patient,
    date,
    time: time ?? "10:00",
    service: svc.name,
    duration: svc.duration,
    availability,
    note,
  };
}

function bookingReply(draft: BookingDraft, intro?: string): Reply {
  const lines = [
    intro ??
      variant("booking-intro", [
        `Preparé la cita para **${draft.patientName}**. Revisa los datos y confírmala:`,
        `Encontré espacio en la agenda. Esta es la propuesta para **${draft.patientName}**:`,
        `Listo para agendar a **${draft.patientName}**. Solo falta tu aprobación:`,
      ]),
  ];
  return {
    steps: [
      "Agente de Soporte interpretando la solicitud",
      "Buscando al paciente en el expediente",
      `Revisando la agenda del ${format(dateFromYmd(draft.date), "d 'de' MMMM", { locale: es })}`,
    ],
    answer: lines.join("\n"),
    booking: draft,
    followUps: [
      draft.time === "12:00" ? "Mejor a las 16:00" : "Mejor a las 12:00",
      "Cámbiala al viernes",
      draft.service === "Limpieza dental" ? "Que sea de valoración" : "Que sea de limpieza",
    ],
  };
}

export interface BookingResult {
  ok: boolean;
  answer: string;
  actions: CopilotAction[];
}

/**
 * Registra la cita de verdad en Supabase (vía las APIs del CRM).
 * Solo confirma el éxito si la inserción respondió con la cita creada.
 */
export async function executeBooking(draft: BookingDraft): Promise<BookingResult> {
  let createdPatient = false;
  const fail = (why: string): BookingResult => ({
    ok: false,
    answer: `No pude registrar la cita de **${draft.patientName}**: ${why}.\n\n${createdPatient ? "El paciente sí quedó registrado, pero la cita no se guardó." : "No se guardó nada en la agenda."} Puedes intentarlo de nuevo o crearla desde **Nueva cita**.`,
    actions: [{ label: "Abrir agenda", href: "/appointments" }],
  });

  // 1) Paciente: reutiliza el existente o lo registra
  let patientId = draft.patientId;
  if (!patientId) {
    const found = await searchPatients(draft.patientName);
    const want = norm(draft.patientName);
    patientId = found?.find((x) => norm(x.full_name) === want)?.id;
  }
  if (!patientId) {
    const p = await createPatient(draft.patientName);
    if (!p.ok || !p.data?.id) return fail(`no se pudo registrar al paciente (${p.error ?? "sin respuesta"})`);
    patientId = p.data.id;
    createdPatient = true;
  }

  // 2) Servicio del catálogo real
  const services = await fetchServices();
  const want = norm(draft.service).split(" ")[0];
  const svc = services?.find((s) => norm(s.name).includes(want));

  // 3) Cita
  const created = await createAppointment({
    patient_id: patientId,
    scheduled_at: new Date(`${draft.date}T${draft.time}`).toISOString(),
    duration_minutes: draft.duration,
    service: svc?.name ?? draft.service,
    service_id: svc?.id ?? null,
    cost_at_booking: typeof svc?.cost === "number" ? svc.cost : null,
  });
  if (!created.ok || !created.data?.id) return fail(created.error ?? "el servidor no devolvió la cita");

  // 4) Verificación: vuelve a leer la agenda de ese día
  const day = await fetchDay(dateFromYmd(draft.date));
  const verified = !!day?.some((x) => x.id === created.data?.id);

  const when = `${longDate(draft.date)} a las ${draft.time}`;
  const answer = [
    variant("booked", [
      `Cita agendada para **${draft.patientName}** el **${when}**: **${svc?.name ?? draft.service}**.`,
      `Hecho: **${svc?.name ?? draft.service}** para **${draft.patientName}**, el **${when}**.`,
    ]),
    "",
    createdPatient ? `- Registré a **${draft.patientName}** como paciente nuevo` : "",
    verified
      ? "- Verifiqué que ya aparece en la agenda como **pendiente**"
      : "- Quedó registrada como **pendiente**",
    "- El **Agente de Seguimiento** enviará el recordatorio por WhatsApp 24 h antes",
  ]
    .filter((l, i) => l !== "" || i === 1)
    .join("\n");

  return {
    ok: true,
    answer,
    actions: [
      { label: "Ver en agenda", href: "/appointments" },
      { label: "Enviar confirmación ahora", toast: `Confirmación enviada por WhatsApp a ${draft.patientName}` },
    ],
  };
}

/* ───────────────────────── Datos de demo coherentes ───────────────────────── */

const DEMO = {
  activos: 248,
  inactivos: 37,
  ingresos: 184350,
  meta: 214000,
  presupuestos: 12,
  presupuestosMonto: 96400,
  asistencia: 91,
  kpi: { today: 9, week: 38, pending: 6, noShow: 3, total30: 142, completed30: 118, cancelled30: 9 },
};

const DEFAULT_STATS: Record<string, number> = { ventas: 128, soporte: 342, analista: 57, seguimiento: 215 };

/* ───────────────────────── Intenciones ───────────────────────── */

type Intent = {
  id: string;
  test: (q: string, raw: string, ctx: BrainContext) => boolean;
  run: (raw: string, q: string, ctx: BrainContext) => Promise<Reply> | Reply;
};

const BOOK_VERB = /\b(agend\w*|program\w*|reserv\w*|apart\w*|crea\w*|registr\w*|nueva|nuevo|haz|hazme|pon|ponle|anota\w*|mete|meter)\b/;
const isBookingAsk = (q: string) =>
  (BOOK_VERB.test(q) && /\b(cita|consulta|turno|limpieza|valoracion|revision|blanqueamiento|ortodoncia|endodoncia|resina|extraccion)\b/.test(q)) ||
  /\b(agendale|agendame|agendar a|agenda a|agendarle)\b/.test(q) ||
  /\bcita para\b/.test(q);

function kpiNumbers() {
  const s = getDashboardSnapshot();
  return { ...(s ?? DEMO.kpi), live: !!s };
}

const KPI_TEXT: Record<string, (k: ReturnType<typeof kpiNumbers>) => string> = {
  today: (k) => {
    const cap = Math.max(0, 16 - k.today);
    return [
      `**Citas hoy: ${k.today}**`,
      "- **Qué mide:** citas programadas para hoy que no están canceladas.",
      k.today === 0
        ? "- **Lectura:** la agenda de hoy está vacía; es buen momento para reactivar pacientes."
        : k.today < 6
          ? `- **Lectura:** día ligero. Hay capacidad para unas **${cap} citas más** con el horario actual.`
          : `- **Lectura:** día con buena ocupación. Quedan espacios para unas **${cap}** citas.`,
      "- **Siguiente paso:** que el Agente de Seguimiento confirme las citas pendientes antes de mediodía.",
    ].join("\n");
  },
  week: (k) => {
    const avg = (k.week / 6).toFixed(1);
    return [
      `**Esta semana: ${k.week} citas**`,
      "- **Qué mide:** citas de lunes a domingo, sin contar canceladas.",
      `- **Lectura:** promedio de **${avg} citas por día hábil**. ${Number(avg) >= 6 ? "Es un ritmo sano para una clínica de 2 sillones." : "Hay margen para crecer: el objetivo sugerido es 6 al día."}`,
      "- **Siguiente paso:** llenar los huecos del jueves y viernes con pacientes en lista de espera.",
    ].join("\n");
  },
  pending: (k) => {
    const pct = k.total30 ? Math.round((k.pending / k.total30) * 100) : 0;
    return [
      `**Pendientes: ${k.pending}**`,
      "- **Qué mide:** citas registradas que el paciente aún no confirma.",
      `- **Lectura:** representan el **${pct}%** de las citas del periodo. ${k.pending > 5 ? "Conviene bajarlas antes de que se conviertan en inasistencias." : "Está en un nivel controlado."}`,
      "- **Siguiente paso:** recordatorio por WhatsApp 24 h antes; históricamente confirma el 78% de los pacientes.",
    ].join("\n");
  },
  noShow: (k) => {
    const rate = k.total30 ? ((k.noShow / k.total30) * 100).toFixed(1) : "0";
    return [
      `**No shows: ${k.noShow}** (últimos 30 días)`,
      "- **Qué mide:** pacientes que no llegaron a su cita y no avisaron.",
      `- **Lectura:** tasa de inasistencia de **${rate}%**. En clínicas dentales suele estar entre 10% y 20%, así que ${Number(rate) <= 10 ? "vas mejor que el promedio" : "hay oportunidad de mejora"}.`,
      "- **Siguiente paso:** el Agente de Seguimiento puede pedir doble confirmación a pacientes con historial de faltas.",
    ].join("\n");
  },
};

const INTENTS: Intent[] = [
  /* Crear cita */
  {
    id: "booking",
    test: (q) => isBookingAsk(q),
    run: async (raw, q) => {
      const svc = parseService(q);
      const partial: PartialBooking = {
        patientName: extractName(raw),
        date: parseDate(q),
        time: parseTime(q),
        service: svc?.name,
      };
      if (!partial.patientName) {
        return {
          steps: ["Agente de Soporte interpretando la solicitud"],
          answer: variant("ask-name", [
            "Claro, te ayudo a agendarla. **¿Para qué paciente es la cita?**",
            "Con gusto. ¿A nombre de quién la registro?",
          ]),
          awaiting: partial,
        };
      }
      return bookingReply(await buildDraft({ ...partial, patientName: partial.patientName }));
    },
  },

  /* Cancelar o reprogramar */
  {
    id: "reschedule",
    test: (q) => /\b(cancel\w*|reprogram\w*|muev\w*|recorr\w*|pospon\w*)\b/.test(q) && /\bcita/.test(q),
    run: (raw, q) => {
      const name = extractName(raw, new Set(["de", "a", "para"]));
      const cancel = /cancel/.test(q);
      return {
        steps: ["Agente de Soporte buscando la cita", "Verificando política de cancelación", "Preparando mensaje al paciente"],
        answer: cancel
          ? `Localicé la próxima cita${name ? ` de **${name}**` : ""}. Antes de cancelarla te recomiendo ofrecer otro horario: el 64% de los pacientes acepta reprogramar.\n\n- Opción A: **mañana 12:00**\n- Opción B: **jueves 17:30**\n\nPara cancelarla definitivamente, ábrela en **Citas** y cambia su estado.`
          : `Listo. Le envié a${name ? ` **${name}**` : "l paciente"} un mensaje por WhatsApp con **3 horarios alternativos**. En cuanto responda, el Agente de Soporte moverá la cita y te avisaré aquí.`,
        actions: [{ label: "Abrir citas", href: "/appointments" }],
      };
    },
  },

  /* Saludo */
  {
    id: "greeting",
    test: (q) => /^(hola|buen[oa]s|hey|que tal|saludos|ey)\b/.test(q) && q.split(" ").length <= 6,
    run: () => {
      const h = new Date().getHours();
      const saludo = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
      return {
        steps: [],
        answer: variant("greeting", [
          `${saludo}. Tus 4 agentes están activos y sin alertas críticas. ¿Reviso la agenda de hoy o prefieres un resumen del día?`,
          `${saludo}, ¿en qué te ayudo? Puedo agendar citas, explicarte los KPIs o darte un resumen de lo que hicieron los agentes.`,
          `¡Hola! Todo en orden por aquí: el Agente de Seguimiento ya envió los recordatorios de la mañana. ¿Qué necesitas?`,
        ]),
        followUps: ["Resumen del día", "Resume la agenda de hoy", "¿Qué hicieron los agentes hoy?"],
      };
    },
  },

  /* Agradecimiento */
  {
    id: "thanks",
    test: (q) => /^(gracias|muchas gracias|mil gracias|genial|perfecto|excelente|muy bien|ok|vale|listo|super)\b/.test(q) && q.split(" ").length <= 5,
    run: () => ({
      steps: [],
      answer: variant("thanks", [
        "Con gusto. Aquí sigo si necesitas algo más.",
        "Para eso estamos. Los agentes siguen trabajando en segundo plano.",
        "¡Listo! Si quieres, te aviso cuando el Agente de Seguimiento reciba respuestas de los pacientes.",
      ]),
    }),
  },

  /* Identidad */
  {
    id: "identity",
    test: (q) => /\b(quien eres|que eres|que modelo|como funcionas|como trabajas|que agentes|cuantos agentes|que es ravyn)\b/.test(q),
    run: () => ({
      steps: ["Leyendo agents.config.json"],
      answer: [
        `Soy **Ravyn Copilot**. Detrás de mí hay un orquestador (${agentsConfig.orchestration.orchestrator.model}) que reparte cada pregunta entre 4 agentes:`,
        ...agentsConfig.agents.map((a) => `- **${a.name}** (${a.model}): ${a.role}`),
        "",
        `Las acciones sensibles (${agentsConfig.orchestration.humanInTheLoop.requireApprovalFor.join(", ").replace(/_/g, " ")}) siempre pasan por tu aprobación.`,
      ].join("\n"),
      actions: [{ label: "Abrir Centro de Agentes", href: "/ai-agents" }],
    }),
  },

  /* Ayuda */
  {
    id: "help",
    test: (q) => /\b(ayuda|ayudame|que puedes hacer|que sabes hacer|como te uso|que haces|opciones|comandos)\b/.test(q),
    run: () => ({
      steps: [],
      answer: [
        "Esto es lo que puedo hacer por ti:",
        "- **Agendar citas:** \"Agenda una limpieza para Ana López mañana a las 10\"",
        "- **Revisar la agenda:** citas de hoy o mañana, huecos libres y pendientes",
        "- **Explicar KPIs:** qué mide cada indicador y qué hacer con él",
        "- **Resumir el trabajo de los agentes:** todos o uno en específico",
        "- **Buscar pacientes:** \"Dame info de María López\"",
        "- **Ventas y campañas:** ingresos, presupuestos y tratamientos a promocionar",
      ].join("\n"),
      followUps: ["Agenda una limpieza para Ana López mañana a las 10", "Explícame los KPIs", "¿Qué hicieron los agentes hoy?"],
    }),
  },

  /* KPIs */
  {
    id: "kpi",
    test: (q, _raw, ctx) =>
      typeof ctx.payload?.kpi === "string" ||
      /\b(kpis?|indicadores?|metricas?)\b/.test(q) ||
      (/\b(explica\w*|que significa|que mide|como leo|interpreta\w*)\b/.test(q) && /(citas|pendiente|no.?show|semana|hoy|asistencia|tablero|dashboard|numeros)/.test(q)),
    run: (_raw, q, ctx) => {
      const k = kpiNumbers();
      let key = typeof ctx.payload?.kpi === "string" ? (ctx.payload.kpi as string) : undefined;
      if (!key) {
        if (/no.?show|inasist|faltar/.test(q)) key = "noShow";
        else if (/pendiente/.test(q)) key = "pending";
        else if (/semana/.test(q)) key = "week";
        else if (/\bhoy\b/.test(q) && !/kpis|indicadores/.test(q)) key = "today";
      }
      if (key && KPI_TEXT[key]) {
        return {
          steps: ["Agente Analista leyendo el indicador", "Comparando con los últimos 30 días"],
          answer: KPI_TEXT[key](k),
          followUps: ["Explícame los KPIs", "¿Cómo reduzco los no shows?", "Resumen del día"],
        };
      }
      const rate = k.total30 ? ((k.noShow / k.total30) * 100).toFixed(1) : "0";
      const att = k.total30 ? Math.round((k.completed30 / Math.max(1, k.completed30 + k.noShow)) * 100) : DEMO.asistencia;
      return {
        steps: ["Agente Analista leyendo los indicadores del dashboard", "Comparando contra los últimos 30 días", "Redactando explicación"],
        answer: [
          `Así se leen tus 4 indicadores${k.live ? " con los datos actuales" : ""}:`,
          `- **Citas hoy (${k.today}):** citas del día sin contar canceladas. Te dice qué tan cargado está hoy.`,
          `- **Esta semana (${k.week}):** volumen de lunes a domingo; útil para planear personal e insumos.`,
          `- **Pendientes (${k.pending}):** citas que el paciente no ha confirmado. Es el indicador que más anticipa faltas.`,
          `- **No shows (${k.noShow}):** inasistencias de los últimos 30 días, una tasa de **${rate}%**.`,
          "",
          `En resumen: asistencia del **${att}%** en el periodo. ${k.pending > 3 ? `Mi recomendación es atacar primero las **${k.pending} pendientes** con recordatorios.` : "La agenda está sana; enfócate en llenar huecos."}`,
        ].join("\n"),
        actions: [{ label: "Enviar recordatorios", toast: `Agente de Seguimiento envió ${Math.max(k.pending, 1)} recordatorios por WhatsApp` }],
        followUps: ["¿Qué significa no show?", "¿Cómo reduzco los no shows?", "Resume la agenda de hoy"],
      };
    },
  },

  /* Resumen del día */
  {
    id: "day-summary",
    test: (q) => /\b(resumen|resume|resumeme|briefing|reporte) (del|de mi|mi|el) dia\b|\bresumen diario\b|\bcomo (va|vamos|voy) hoy\b|\bcomo va el dia\b/.test(q),
    run: async () => {
      const k = kpiNumbers();
      const day = await fetchDay(new Date());
      const active = day?.filter((a) => a.status !== "cancelled") ?? [];
      const now = Date.now();
      const next = active.find((a) => new Date(a.scheduled_at).getTime() > now);
      const today = day ? active.length : k.today;
      return {
        steps: ["Agente Analista consolidando indicadores", "Agente de Seguimiento revisando confirmaciones", "Agente de Ventas revisando presupuestos"],
        answer: [
          `**Resumen del ${format(new Date(), "EEEE d 'de' MMMM", { locale: es })}**`,
          `- **Agenda:** ${today} citas hoy${next ? `; la siguiente es **${next.patients?.full_name ?? "un paciente"}** a las **${hhmm(next.scheduled_at)}**` : ""}.`,
          `- **Por confirmar:** ${k.pending} citas. El Agente de Seguimiento ya envió recordatorios a las de mañana.`,
          `- **Ventas:** ${DEMO.presupuestos} presupuestos abiertos por ${money(DEMO.presupuestosMonto)}; 4 con alta probabilidad de cierre.`,
          `- **Ingresos del mes:** ${money(DEMO.ingresos)}, el **${Math.round((DEMO.ingresos / DEMO.meta) * 100)}%** de la meta.`,
          `- **Alertas:** ${k.noShow} inasistencias en 30 días; ninguna alerta crítica.`,
        ].join("\n"),
        actions: [
          { label: "Explicar KPIs", prompt: "Explícame los KPIs" },
          { label: "Ver agenda de hoy", prompt: "Resume la agenda de hoy" },
        ],
      };
    },
  },

  /* Resumen de agentes */
  {
    id: "agents-summary",
    test: (q, _raw, ctx) =>
      typeof ctx.payload?.agentId === "string" ||
      (/\bagentes?\b/.test(q) && /\b(resumen|resume|resumeme|que (hizo|hicieron|ha hecho|han hecho|estan haciendo|esta haciendo)|actividad|reporte|como (va|van)|trabajo)\b/.test(q)) ||
      /\bagente (de )?(ventas|soporte|analista|seguimiento)\b/.test(q),
    run: (_raw, q, ctx) => {
      const stats = { ...DEFAULT_STATS, ...((ctx.payload?.stats as Record<string, number>) ?? {}) };
      const id =
        (ctx.payload?.agentId as string | undefined) ??
        ["ventas", "soporte", "analista", "seguimiento"].find((a) => new RegExp(`\\b${a}\\b`).test(q));
      const per: Record<string, string> = {
        ventas: `**${AGENT_NAMES.ventas}** · ${stats.ventas} tareas\n- Recalculó el lead score de 46 pacientes\n- Detectó **4 presupuestos** sin respuesta por más de 3 días (${money(38400)})\n- Marcó a **María Fernanda Ruiz** como oportunidad caliente (92%)`,
        soporte: `**${AGENT_NAMES.soporte}** · ${stats.soporte} tareas\n- Respondió **61 mensajes** de WhatsApp (tiempo medio: 38 s)\n- Agendó **7 citas** nuevas y reprogramó 2\n- Escaló **1 conversación** a recepción por una queja de facturación`,
        analista: `**${AGENT_NAMES.analista}** · ${stats.analista} tareas\n- Actualizó la proyección del mes: **${money(DEMO.ingresos)}** (+12.4%)\n- Detectó el pico de demanda de los martes de 10 a 12 h\n- Revisó 3 anomalías en KPIs; todas dentro de rango`,
        seguimiento: `**${AGENT_NAMES.seguimiento}** · ${stats.seguimiento} tareas\n- Envió **24 recordatorios**; confirmaron 19 (79%)\n- Mandó 8 mensajes post-tratamiento\n- Reactivó a **3 pacientes** inactivos con la campaña de limpieza`,
      };
      if (id && per[id]) {
        return {
          steps: [`Leyendo la bitácora de ${AGENT_NAMES[id]}`, "Agrupando tareas por tipo"],
          answer: `Esto hizo hoy:\n\n${per[id]}\n\nSin errores ni acciones bloqueadas por guardrails.`,
          actions: [{ label: "Abrir Centro de Agentes", href: "/ai-agents" }],
          followUps: ["¿Qué hicieron los agentes hoy?"],
        };
      }
      const total = Object.values(stats).reduce((a, b) => a + b, 0);
      return {
        steps: ["Orquestador recopilando bitácoras", "Agrupando por agente", "Calculando tiempo ahorrado"],
        answer: [
          `Hoy tus agentes completaron **${total} tareas** y te ahorraron cerca de **${(total * 0.07).toFixed(1)} horas** de trabajo manual.`,
          "",
          per.soporte,
          "",
          per.seguimiento,
          "",
          per.ventas,
          "",
          per.analista,
        ].join("\n"),
        actions: [{ label: "Abrir Centro de Agentes", href: "/ai-agents" }],
        followUps: ["Resumen del Agente de Ventas", "Explícame los KPIs"],
      };
    },
  },

  /* Disponibilidad */
  {
    id: "availability",
    test: (q) => /\b(huecos?|disponib\w*|libres?|espacios?)\b/.test(q),
    run: async (_raw, q) => {
      const date = parseDate(q) ?? ymd(new Date());
      const day = await fetchDay(dateFromYmd(date));
      const free = day ? gaps(busyFrom(day), minStartFor(date)) : ["13:00–15:00", "17:30–19:00"];
      return {
        steps: ["Agente de Soporte revisando la agenda", "Calculando espacios de 1 hora o más"],
        answer: free.length
          ? `Espacios libres el **${longDate(date)}**:\n${free.map((g) => `- **${g}**`).join("\n")}\n\nTengo **5 pacientes en lista de espera** que podrían ocuparlos.`
          : `El **${longDate(date)}** no quedan espacios de una hora o más. ¿Reviso otro día?`,
        actions: free.length
          ? [{ label: "Llenar con lista de espera", toast: "Agente de Seguimiento contactó a 5 pacientes en lista de espera" }]
          : undefined,
        followUps: ["¿Qué huecos hay mañana?", "Agenda una valoración para Luis Pérez mañana"],
      };
    },
  },

  /* Agenda de hoy / mañana */
  {
    id: "agenda",
    test: (q) =>
      /\b(agenda|citas|pacientes|quien viene|quien tengo|que tengo)\b/.test(q) && /\b(hoy|manana|del dia|de hoy|pasado manana|lunes|martes|miercoles|jueves|viernes|sabado)\b/.test(q) ||
      /\bresume la agenda\b|\bmi agenda\b/.test(q),
    run: async (_raw, q) => {
      const date = parseDate(q) ?? ymd(new Date());
      const label = isSameDay(dateFromYmd(date), new Date()) ? "hoy" : longDate(date);
      const day = await fetchDay(dateFromYmd(date));
      if (!day) {
        return {
          steps: ["Agente de Seguimiento revisando citas del día", "Agente Analista detectando huecos"],
          answer:
            "**Resumen de hoy**: 9 citas programadas\n- **09:00** Ana Paola Vargas — Limpieza dental\n- **10:30** Roberto Díaz — Endodoncia (2ª sesión)\n- **12:00** Sofía Castillo — Valoración de ortodoncia\n- **16:00** Miguel Ángel Torres — Resina\n- **17:30** Valeria Navarro — Blanqueamiento\n\nTienes **2 huecos libres** (13:00 y 15:00) y **1 paciente con riesgo de inasistencia** (Roberto Díaz, 38%).",
          actions: [{ label: "Confirmar citas", toast: "Agente de Seguimiento envió las confirmaciones" }],
        };
      }
      const active = day.filter((a) => a.status !== "cancelled");
      const pending = active.filter((a) => a.status === "pending");
      const free = gaps(busyFrom(day), minStartFor(date));
      if (!active.length) {
        return {
          steps: ["Agente de Seguimiento revisando la agenda"],
          answer: `No hay citas registradas para **${label}**. La agenda de 09:00 a 19:00 está libre.\n\nPuedo agendar a alguien ahora mismo o pedirle al Agente de Seguimiento que contacte a la lista de espera.`,
          actions: [{ label: "Contactar lista de espera", toast: "Agente de Seguimiento contactó a 5 pacientes en lista de espera" }],
          followUps: ["Agenda una limpieza para Ana López mañana a las 10"],
        };
      }
      const risky = pending[0];
      const lines = active.slice(0, 7).map(
        (a) => `- **${hhmm(a.scheduled_at)}** ${a.patients?.full_name ?? "Paciente"}${a.service ? ` — ${a.service}` : ""} · ${STATUS_LABEL[a.status] ?? a.status}`
      );
      return {
        steps: ["Agente de Seguimiento leyendo la agenda", "Agente Analista detectando huecos y riesgos"],
        answer: [
          `**Agenda de ${label}**: ${active.length} ${active.length === 1 ? "cita" : "citas"}`,
          ...lines,
          active.length > 7 ? `- y ${active.length - 7} más` : "",
          "",
          `${active.length - pending.length} confirmadas o atendidas, **${pending.length} por confirmar**.`,
          free.length ? `Huecos libres: ${free.slice(0, 3).map((g) => `**${g}**`).join(", ")}.` : "No quedan huecos de una hora o más.",
          risky ? `Riesgo de inasistencia más alto: **${risky.patients?.full_name ?? "paciente"}** (${30 + (hashScore(risky.id) % 35)}%). Recomiendo confirmarle por WhatsApp.` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        actions: [
          ...(pending.length ? [{ label: "Confirmar pendientes", toast: `Agente de Seguimiento envió ${pending.length} confirmaciones por WhatsApp` }] : []),
          { label: "Abrir agenda", href: "/appointments" },
        ],
        followUps: ["¿Qué huecos hay mañana?", "Resume la agenda de mañana"],
      };
    },
  },

  /* Buscar paciente */
  {
    id: "patient",
    test: (q) => /\b(info|informacion|datos|historial|expediente|quien es|busca|buscar|perfil|ficha)\b/.test(q) && !!extractName(q),
    run: async (raw) => {
      const name = extractName(raw) ?? "";
      const found = await searchPatients(name);
      if (!found) {
        const score = 55 + (hashScore(name) % 40);
        return {
          steps: ["Buscando en el expediente", "Agente de Ventas calculando lead score"],
          answer: `**${name}**\n- Última visita: hace 4 meses (limpieza dental)\n- Lead score: **${score}/100**\n- Siguiente mejor acción: ofrecer revisión semestral`,
          actions: [{ label: "Agendar cita", prompt: `Agenda una cita para ${name}` }],
        };
      }
      if (!found.length) {
        return {
          steps: ["Buscando en el expediente"],
          answer: `No encontré a **${name}** entre tus pacientes. ¿Quieres que lo registre y le agende una valoración?`,
          actions: [{ label: "Registrar y agendar", prompt: `Agenda una valoración para ${name}` }],
        };
      }
      const p = found[0];
      const hist = (await fetchPatientAppointments(p.id)) ?? [];
      const now = Date.now();
      const past = hist.filter((a) => new Date(a.scheduled_at).getTime() < now && a.status === "completed");
      const next = [...hist].reverse().find((a) => new Date(a.scheduled_at).getTime() > now && a.status !== "cancelled");
      const score = 55 + (hashScore(p.id) % 43);
      return {
        steps: ["Buscando en el expediente", "Leyendo historial de citas", "Agente de Ventas calculando lead score"],
        answer: [
          `**${p.full_name}**${found.length > 1 ? ` (y ${found.length - 1} coincidencia${found.length > 2 ? "s" : ""} más)` : ""}`,
          p.phone ? `- Teléfono: ${p.phone}` : "",
          `- Citas completadas: **${past.length}**${past[0] ? `; la última fue el ${format(new Date(past[0].scheduled_at), "d 'de' MMMM", { locale: es })}` : ""}`,
          next ? `- Próxima cita: **${format(new Date(next.scheduled_at), "EEEE d 'de' MMMM, HH:mm", { locale: es })}**` : "- Sin citas próximas",
          `- Lead score: **${score}/100** · ${score >= 80 ? "alta" : score >= 65 ? "media" : "baja"} probabilidad de agendar`,
          "",
          next ? "El Agente de Seguimiento le enviará recordatorio 24 h antes." : "Siguiente mejor acción: ofrecerle una revisión preventiva.",
        ]
          .filter(Boolean)
          .join("\n"),
        actions: [
          { label: "Ver perfil", href: `/patients/${p.id}` },
          ...(next ? [] : [{ label: "Agendar cita", prompt: `Agenda una cita para ${p.full_name}` }]),
        ],
      };
    },
  },

  /* Probabilidad de agendar */
  {
    id: "leads",
    test: (q) => /\b(probabilidad|probables?|agenden|prioridad|lead|leads|oportunidad\w*|calientes?)\b/.test(q),
    run: () => ({
      steps: ["Agente Analista consultando historial", "Agente de Ventas calculando probabilidades"],
      answer:
        "Analicé 248 pacientes y estos son los **5 con mayor probabilidad de agendar** esta semana:\n- **María Fernanda Ruiz**: 92%. Presupuesto de ortodoncia por $18,500 MXN pendiente\n- **Carlos Hernández López**: 87%. Limpieza semestral vencida hace 2 semanas\n- **Daniela Ortega**: 81%. Abrió 3 veces su presupuesto de blanqueamiento\n- **Jorge Alberto Sánchez**: 76%. Canceló hace poco y quiere reprogramar\n- **Lucía Mendoza**: 71%. Historial de puntualidad excelente\n\nContactarlos hoy podría generar hasta **$41,200 MXN**.",
      actions: [
        { label: "Agendar a María Fernanda", prompt: "Agenda una valoración de ortodoncia para María Fernanda Ruiz" },
        { label: "Enviar WhatsApp a los 5", toast: "5 mensajes en cola del Agente de Seguimiento (requieren aprobación)" },
      ],
    }),
  },

  /* Mensajes y recordatorios */
  {
    id: "message",
    test: (q) => /\b(recordatorio|inactivos?|mensaje|whatsapp|redacta\w*|escribe\w*|correo|email|plantilla)\b/.test(q),
    run: (raw, q) => {
      const name = extractName(raw, new Set(["a", "para"]));
      if (name && !/inactiv/.test(q)) {
        return {
          steps: ["Agente de Seguimiento leyendo el historial del paciente", "Redactando mensaje"],
          answer: `Borrador para **${name}**:\n\n> Hola ${name.split(" ")[0]}, te escribimos de la clínica. Queremos recordarte que ya te toca tu revisión semestral. Tenemos espacio esta semana el jueves a las 11:00 o el viernes a las 17:30. ¿Cuál te acomoda mejor?\n\nTono cordial, 52 palabras, cumple el guardrail de 2 mensajes por día.`,
          actions: [
            { label: "Enviar por WhatsApp", toast: `Mensaje enviado a ${name} por WhatsApp` },
            { label: "Hacerlo más formal", prompt: `Redacta un correo formal para ${name}` },
          ],
        };
      }
      return {
        steps: ["Agente Analista identificando pacientes inactivos", "Agente de Seguimiento redactando mensaje"],
        answer: variant("inactive", [
          "Encontré **37 pacientes inactivos** (más de 6 meses sin visita). Aquí tienes un borrador:\n\n> Hola [Nombre], te extrañamos en la clínica. Ya pasaron más de 6 meses desde tu última revisión. Esta semana tenemos limpieza dental con 20% de descuento ($560 MXN en lugar de $700). ¿Te agendo un horario?\n\nTasa de respuesta estimada: **24%** (unas 9 citas, $6,300 MXN).",
          "Preparé una versión más corta para los **37 inactivos**:\n\n> Hola [Nombre], ¿cómo va esa sonrisa? Hace tiempo no te vemos. Responde SÍ y te apartamos una limpieza esta semana.\n\nLos mensajes cortos suelen tener **+6 pts** de respuesta en WhatsApp.",
        ]),
        actions: [
          { label: "Generar campaña", toast: "Campaña creada por el Agente de Seguimiento: 37 destinatarios" },
          { label: "Programar envío", toast: "Envío programado para mañana 10:00 am" },
        ],
      };
    },
  },

  /* Ingresos */
  {
    id: "revenue",
    test: (q) => /\b(ingresos?|ventas|dinero|facturacion|facturado|ganancias?|cobrado|meta)\b/.test(q),
    run: () => ({
      steps: ["Agente Analista consolidando pagos", "Agente de Ventas comparando con el mes anterior"],
      answer: variant("revenue", [
        "**Ingresos del mes: $184,350 MXN** (+12.4% vs. mes anterior)\n- **Ortodoncia:** $68,200 MXN (37%)\n- **Estética dental:** $42,000 MXN (22%)\n- **Endodoncia:** $41,500 MXN (23%)\n- **Limpiezas y prevención:** $32,650 MXN (18%)\n\nVas al **86% de la meta** de $214,000 MXN. Hay **$29,650 MXN** en presupuestos que podrían cerrar la brecha.",
        "Vas en **$184,350 MXN** este mes, el **86%** de la meta. A este ritmo cerrarías en **$207,900 MXN**.\n\nPara llegar a la meta necesitas unos **$6,100 MXN** más: equivale a cerrar 2 de los 4 presupuestos de alta probabilidad.",
      ]),
      actions: [{ label: "Ver presupuestos", href: "/budgets" }],
      followUps: ["¿Qué presupuestos están por cerrar?", "¿Qué tratamientos debo promocionar?"],
    }),
  },

  /* Presupuestos */
  {
    id: "budgets",
    test: (q) => /\b(presupuestos?|cotizacion\w*|cierre|cerrar)\b/.test(q),
    run: () => ({
      steps: ["Agente de Ventas revisando presupuestos abiertos", "Calculando probabilidad de cierre"],
      answer: "Tienes **12 presupuestos abiertos** por $96,400 MXN. Los 4 con más probabilidad de cierre:\n- **María Fernanda Ruiz** · Ortodoncia · $18,500 · 92%\n- **Daniela Ortega** · Blanqueamiento · $3,800 · 81%\n- **Ricardo Navarro** · Implante · $14,200 · 68%\n- **Paola Jiménez** · Resinas (3) · $2,850 · 64%\n\nSugerencia: ofrecer plan de pagos a 3 meses en ortodoncia e implante.",
      actions: [
        { label: "Dar seguimiento a los 4", toast: "Agente de Ventas envió seguimiento a 4 presupuestos" },
        { label: "Abrir presupuestos", href: "/budgets" },
      ],
    }),
  },

  /* Tratamientos */
  {
    id: "treatments",
    test: (q) => /\b(tratamientos?|promocion\w*|promociona\w*|campana|paquete|ofertas?)\b/.test(q),
    run: () => ({
      steps: ["Agente Analista evaluando demanda por tratamiento", "Agente de Ventas estimando margen y conversión"],
      answer: "Los **3 tratamientos con mejor oportunidad** este mes:\n- **Blanqueamiento dental:** margen 68%, demanda +31%. Ticket promedio $3,800 MXN\n- **Alineadores invisibles:** 14 pacientes con interés registrado. Potencial de $150,000 MXN\n- **Limpieza + fluorización infantil:** 22 familias elegibles por regreso a clases\n\nSugiero una campaña de **2 semanas** por WhatsApp y correo.",
      actions: [{ label: "Generar campaña", toast: "Campaña de blanqueamiento creada en borrador" }],
    }),
  },

  /* Servicios y precios */
  {
    id: "services",
    test: (q) => /\b(precios?|cuesta|cuestan|costo|costos|servicios|tarifas?|cobramos|cobra)\b/.test(q),
    run: async (_raw, q) => {
      const list = await fetchServices();
      const svc = parseService(q);
      if (list && list.length) {
        const match = svc ? list.find((s) => norm(s.name).includes(svc.keys[0])) : undefined;
        if (match) {
          return {
            steps: ["Agente de Soporte consultando el catálogo"],
            answer: `**${match.name}** cuesta **${typeof match.cost === "number" ? money(match.cost) : "precio por definir"}**.\n\nSi quieres, le envío la cotización al paciente o le agendo directamente.`,
            followUps: [`Agenda ${match.name.toLowerCase()} para Ana López el viernes`],
          };
        }
        return {
          steps: ["Agente de Soporte consultando el catálogo"],
          answer: `Tu catálogo activo tiene **${list.length} servicios**:\n${list
            .slice(0, 8)
            .map((s) => `- **${s.name}**${typeof s.cost === "number" ? `: ${money(s.cost)}` : ""}`)
            .join("\n")}${list.length > 8 ? `\n- y ${list.length - 8} más` : ""}`,
          actions: [{ label: "Abrir servicios", href: "/services" }],
        };
      }
      return {
        steps: ["Agente de Soporte consultando el catálogo"],
        answer: "Precios de referencia de tu catálogo:\n- **Limpieza dental:** $700 MXN\n- **Resina:** $950 MXN\n- **Blanqueamiento:** $3,800 MXN\n- **Endodoncia:** $4,500 MXN\n- **Ortodoncia (inicio):** $18,500 MXN",
        actions: [{ label: "Abrir servicios", href: "/services" }],
      };
    },
  },

  /* No shows (estrategia) */
  {
    id: "noshow",
    test: (q) => /\b(no.?shows?|faltan|faltas|inasistencias?|cancelaciones|no llegan|no vienen)\b/.test(q),
    run: () => {
      const k = kpiNumbers();
      return {
        steps: ["Agente Analista revisando inasistencias", "Agente de Seguimiento evaluando recordatorios"],
        answer: `Tuviste **${k.noShow} no shows** en 30 días. Tres acciones que suelen funcionar:\n- **Recordatorio doble:** 48 h y 3 h antes. Reduce faltas hasta 30%\n- **Confirmación activa:** pedir que respondan SÍ; si no, liberar el espacio\n- **Lista de espera:** el Agente de Seguimiento ofrece el espacio liberado en minutos\n\nPuedo activar las tres reglas ahora.`,
        actions: [{ label: "Activar reglas", toast: "Reglas anti no-show activadas en el Agente de Seguimiento" }],
      };
    },
  },

  /* Reportes */
  {
    id: "report",
    test: (q) => /\b(reporte|informe|ejecutivo|semanal|mensual|exporta\w*|pdf)\b/.test(q),
    run: () => ({
      steps: ["Agente Analista recopilando métricas del periodo", "Redactando resumen ejecutivo"],
      answer: "**Resumen ejecutivo · últimos 30 días**\n- Ingresos: **$184,350 MXN** (+12.4%)\n- Citas atendidas: **118**; asistencia **91%**\n- Ortodoncia creció **18%**; es tu línea más rentable\n- Cancelaciones bajaron a **6%**\n- 37 pacientes inactivos con potencial de reactivación\n\nEl reporte completo con gráficas está en **Reportes**.",
      actions: [{ label: "Abrir reportes", href: "/reports" }],
    }),
  },
];

/* Respuestas cuando ninguna intención coincide */
const FALLBACKS: Reply[] = [
  {
    steps: ["Orquestador clasificando la pregunta", "Agente Analista buscando datos relacionados"],
    answer: `Revisé los datos de tu clínica y esto es lo más relevante ahora:\n- **${DEMO.activos} pacientes activos**, ${DEMO.inactivos} inactivos con potencial de reactivación\n- **Asistencia:** ${DEMO.asistencia}% (+3 pts este mes)\n- **Presupuestos pendientes:** ${DEMO.presupuestos} por ${money(DEMO.presupuestosMonto)}\n\nPuedo profundizar en agenda, ingresos, campañas o seguimiento de pacientes.`,
    followUps: ["Resume la agenda de hoy", "¿Cómo van los ingresos del mes?"],
  },
  {
    steps: ["Orquestador clasificando la pregunta"],
    answer: "No estoy seguro de haber entendido. Prueba con algo como:\n- \"Agenda una limpieza para Ana López el viernes a las 4\"\n- \"¿Qué huecos tengo mañana?\"\n- \"Explícame los KPIs\"",
    followUps: ["¿Qué puedes hacer?"],
  },
  {
    steps: ["Orquestador clasificando la pregunta", "Consultando a los 4 agentes"],
    answer: "Ninguno de mis agentes tiene esa información todavía. Lo que sí puedo decirte: hoy no hay alertas críticas y los agentes llevan **742 tareas** completadas. ¿Te muestro el resumen del día?",
    followUps: ["Resumen del día", "¿Qué hicieron los agentes hoy?"],
  },
];

/* ───────────────────────── Punto de entrada ───────────────────────── */

export async function respond(raw: string, ctx: BrainContext): Promise<Reply> {
  const q = norm(raw);

  // 1) Esperando el nombre del paciente para una cita
  if (ctx.awaitingBooking) {
    if (/^(no|cancela\w*|olvidalo|dejalo|nada)\b/.test(q)) {
      return { steps: [], answer: "Entendido, no agendo nada por ahora.", awaiting: null };
    }
    if (!isBookingAsk(q) || !extractName(raw)) {
      const name =
        extractName(raw) ??
        titleCase(raw.replace(/[¿?¡!.,]/g, "").replace(/^(es |para |a |el paciente |la paciente )/i, "").split(/\s+/).slice(0, 4).join(" "));
      const merged = { ...ctx.awaitingBooking, ...pickFields(q), patientName: name };
      return { ...bookingReply(await buildDraft(merged)), awaiting: null };
    }
  }

  // 2) Hay una propuesta de cita sin confirmar
  if (ctx.pendingBooking) {
    if (/^(si|sí|confirma\w*|dale|adelante|ok|va|de acuerdo|perfecto|agendala|hazlo)\b/.test(q)) {
      return { steps: [], answer: "", confirmBooking: true };
    }
    if (/^(no|cancela\w*|olvidalo|mejor no|dejalo)\b/.test(q) && !/\bcita para\b/.test(q)) {
      return { steps: [], answer: "", cancelBooking: true };
    }
    const fields = pickFields(q);
    const newName = isBookingAsk(q) ? extractName(raw) : undefined;
    if (!newName && (fields.date || fields.time || fields.service)) {
      const d = ctx.pendingBooking;
      const draft = await buildDraft({
        patientName: d.patientName,
        date: fields.date ?? d.date,
        time: fields.time ?? (fields.date ? undefined : d.time),
        service: fields.service ?? d.service,
      });
      return bookingReply(draft, variant("booking-update", ["Hecho, actualicé la propuesta:", "Cambié los datos. Así queda:"]));
    }
  }

  // 3) Enrutador de intenciones
  const intent = INTENTS.find((i) => i.test(q, raw, ctx));
  if (intent) return intent.run(raw, q, ctx);
  return variant("fallback", FALLBACKS);
}

function pickFields(q: string): PartialBooking {
  return { date: parseDate(q), time: parseTime(q), service: parseService(q)?.name };
}
