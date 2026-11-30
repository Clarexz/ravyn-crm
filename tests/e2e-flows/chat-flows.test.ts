// Flujos de demo del chat de agentes por giro: cada agente pide lo que falta con tarjetas de eleccion (cliente, servicio,
// horario, oportunidad, prospectos...) y la cadena completa termina en la accion real (o en una accion pendiente de aprobacion).
// Corre sobre el mundo de pruebas (base de demo real): el LLM es el mismo DemoLlmClient de la app.
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractCards, fillTemplate, type ChoiceCard } from "@/lib/agents/chatCards";
import { DemoLlmClient } from "@/lib/agents/demoLlm";
import { runSpecialist } from "@/lib/agents/runtime";
import type { SpecialistName } from "@/lib/agents/prompts";
import { buildIndustryContext } from "@/lib/industry/packs";
import { loadTenantConfig } from "@/lib/industry/server";
import type { IndustryType } from "@/types/database";
import { DEMO_ORG_ID, World, type Row } from "./world";

vi.mock("@/lib/supabase/auth", async () => (await import("./world")).authMock);

let w: World;
afterEach(() => w.dispose());

const GIROS: IndustryType[] = ["health", "restaurant", "real_estate", "professional_services"];

async function say(agent: SpecialistName, text: string) {
  const db = w.db.asClient();
  const industryContext = buildIndustryContext(await loadTenantConfig(db, DEMO_ORG_ID), w.clock);
  const run = await runSpecialist(agent, text, { llm: new DemoLlmClient(), organizationId: DEMO_ORG_ID, db, now: w.clock, industryContext });
  const { text: reply, cards } = extractCards(run.reply);
  return { reply, cards: cards as ChoiceCard[], tools: run.tools.map((t) => t.name), traces: run.tools };
}
type Said = Awaited<ReturnType<typeof say>>;

// El usuario elige la opcion `index` (o las indicadas) de la primera tarjeta y se envia el mensaje de seguimiento.
const follow = (r: Said, index: number | number[] = 0, id?: string): string => {
  const card = id ? r.cards.find((c) => c.id === id) : r.cards[0];
  expect(card, `tarjeta ${id ?? "(primera)"} en: ${r.reply}`).toBeTruthy();
  const picked = (Array.isArray(index) ? index : [index]).map((i) => card!.options[i]);
  expect(picked.every(Boolean)).toBe(true);
  return fillTemplate(card!.replyTemplate, picked);
};

const pendingOf = (r: Said) => r.traces.find((t) => t.pending)?.pending;
const labels = (r: Said, id?: string) => (id ? r.cards.find((c) => c.id === id) : r.cards[0])!.options.map((o) => o.label);
const names = (table: string, col = "full_name") => w.rows(table).map((r) => String(r[col]));
const DENTAL = /\b(dental|dientes?|dentista|blanqueamiento|ortodoncia|endodoncia|limpieza)\b/i;

describe.each(GIROS)("Ventas (%s)", (giro) => {
  it("cotizar con descuento sin nombre: elige cliente, elige servicio y queda pendiente por descuento critico", async () => {
    w = new World({ vertical: giro });
    const a = await say("sales", "Cotiza con 20% de descuento");
    expect(a.tools).toEqual(["search_contact"]);
    expect(a.cards[0].id).toBe("contact");
    expect(labels(a).every((l) => names("contacts").includes(l))).toBe(true);
    if (giro !== "health") expect(labels(a).join(" ")).not.toMatch(DENTAL);

    const b = await say("sales", follow(a));
    expect(b.tools).toEqual(["search_contact", "search_catalog"]);
    expect(b.cards[0].id).toBe("item");
    expect(labels(b).every((l) => names("items", "name").includes(l))).toBe(true);

    const c = await say("sales", follow(b));
    expect(c.tools).toEqual(["search_contact", "search_catalog", "create_opportunity"]);
    const pending = pendingOf(c);
    expect(pending?.summary).toMatch(/20% de descuento/);
    expect(c.reply).toMatch(/espera de aprobaci[oó]n/);
    const action = w.action(pending!.actionId);
    expect(action).toMatchObject({ status: "pending", agent_name: "sales" });
    expect((action.payload as { critical: boolean; input: Row }).critical).toBe(true);
    expect((action.payload as { input: Row }).input.discount_percent).toBe(20);
    const item = w.rows("items").find((i) => i.name === b.cards[0].options[0].label)!;
    expect((action.payload as { input: Row }).input.value).toBe(Number(item.price));
  });

  it("descuento pedido sin porcentaje: se elige de una lista", async () => {
    w = new World({ vertical: giro });
    const contact = names("contacts")[0];
    const a = await say("sales", `Cotiza con descuento para ${contact} por $1,000`);
    expect(a.cards[0].id).toBe("discount");
    expect(labels(a)).toEqual(["5%", "10%", "15%", "20%"]);
    const b = await say("sales", follow(a, 0));
    expect(b.tools).toEqual(["search_contact", "create_opportunity"]);
    // Con 5% no es critica; en autonomia equilibrada crear una oportunidad igual espera aprobacion, pero sin la marca de critica.
    const action = w.action(pendingOf(b)!.actionId);
    expect((action.payload as { critical: boolean; input: Row }).critical).toBe(false);
    expect((action.payload as { input: Row }).input.discount_percent).toBe(5);
  });

  it("mover una oportunidad: elige oportunidad, elige etapa y cerrarla queda como accion critica", async () => {
    w = new World({ vertical: giro });
    const a = await say("sales", "Muestra las oportunidades en negociación");
    expect(a.tools).toEqual(["search_contact"]);
    if (a.cards.length === 0) {
      expect(a.reply).toMatch(/No hay/);
      return;
    }
    const b = await say("sales", follow(a));
    expect(b.tools).toEqual(["search_contact"]);
    expect(b.cards[0].id).toBe("stage");
    const won = b.cards[0].options.findIndex((o) => o.id === "won");
    const c = await say("sales", follow(b, won));
    expect(c.tools).toEqual(["search_contact", "update_stage"]);
    const pending = pendingOf(c);
    expect(pending).toBeTruthy();
    expect((w.action(pending!.actionId).payload as { critical: boolean }).critical).toBe(true);
  });
});

describe.each(GIROS)("Agenda (%s)", (giro) => {
  it("disponibilidad: elige horario, elige cliente (y mesa/propiedad si aplica) y la cita queda pendiente", async () => {
    w = new World({ vertical: giro });
    const a = await say("booking", "¿Qué disponibilidad hay mañana?");
    expect(a.tools).toEqual(["check_availability"]);
    expect(a.cards[0].id).toBe("slot");
    expect(a.cards[0].options.length).toBeGreaterThanOrEqual(3);

    const b = await say("booking", follow(a, 1));
    expect(b.tools).toEqual(["search_contact"]);
    expect(b.cards[0].id).toBe("contact");
    expect(labels(b).every((l) => names("contacts").includes(l))).toBe(true);

    let c = await say("booking", follow(b, 0));
    expect(c.tools.slice(0, 2)).toEqual(["search_contact", "search_catalog"]);
    if (giro === "restaurant" || giro === "real_estate") {
      expect(c.cards[0].id).toBe("item");
      expect(labels(c).every((l) => names("items", "name").includes(l))).toBe(true);
      c = await say("booking", follow(c, 0));
    }
    expect(c.tools).toContain("create_booking");
    const pending = pendingOf(c);
    expect(pending).toBeTruthy();
    const input = (w.action(pending!.actionId).payload as { input: Row }).input;
    const wanted = a.cards[0].options[1].id.slice(-5); // "HH:MM"
    expect(String(input.scheduled_at)).toMatch(/T\d\d:\d\d/);
    expect(wanted).toMatch(/^\d\d:\d\d$/);
  });

  it("cancelar sin nombrar la cita: lista a quienes tienen una proxima y la cancelacion es critica", async () => {
    w = new World({ vertical: giro });
    const a = await say("booking", "Cancela una cita");
    expect(a.tools).toEqual(["search_contact"]);
    expect(a.cards[0].id).toBe("contact");
    expect(a.cards[0].options.every((o) => o.detail?.startsWith("Próxima"))).toBe(true);
    const b = await say("booking", follow(a));
    expect(b.tools).toEqual(["search_contact", "cancel_booking"]);
    const pending = pendingOf(b);
    expect((w.action(pending!.actionId).payload as { critical: boolean }).critical).toBe(true);
  });

  it("reprogramar: elige cliente, elige nuevo horario y se mueve", async () => {
    w = new World({ vertical: giro });
    const a = await say("booking", "Reprograma una cita de la próxima semana");
    expect(a.cards[0].id).toBe("contact");
    const b = await say("booking", follow(a));
    expect(b.tools).toEqual(["search_contact", "check_availability"]);
    expect(b.cards[0].id).toBe("slot");
    const c = await say("booking", follow(b, 0));
    expect(c.tools).toEqual(["search_contact", "check_availability", "reschedule_booking"]);
    expect(c.traces.at(-1)?.ok).toBe(true);
  });

  it("hora ocupada: ofrece las que si estan libres", async () => {
    w = new World({ vertical: giro });
    const contact = names("contacts")[0];
    const r = await say("booking", `Agenda una cita para ${contact} el 2026-10-16 a las 03:00`);
    expect(r.cards[0].id).toBe("slot");
    expect(r.reply).toMatch(/no est[aá] libre/);
  });
});

describe.each(GIROS)("Recepcionista (%s)", (giro) => {
  it("saludo con inicios rapidos; ficha eligiendo de la lista; nota eligiendo de ejemplos", async () => {
    w = new World({ vertical: giro });
    const hi = await say("receptionist", "Hola, buenos días");
    expect(hi.tools).toEqual([]);
    expect(hi.cards[0].options).toHaveLength(3);

    const list = await say("receptionist", follow(hi, 0));
    expect(list.cards[0].id).toBe("contact");
    const ficha = await say("receptionist", follow(list, 0));
    expect(ficha.reply).toMatch(/^Ficha de /);
    expect(ficha.reply).toMatch(/próximas/);
    expect(ficha.cards[0].options.map((o) => o.label)).toEqual(["Ver su ficha", "Agregar una nota"]);

    const presets = await say("receptionist", follow(ficha, 1));
    expect(presets.cards[0].id).toBe("note");
    const noteList = await say("receptionist", "Registra una nota");
    expect(noteList.cards[0].id).toBe("contact");
    const saved = await say("receptionist", follow(presets, 0));
    expect(saved.tools).toEqual(["search_contact", "update_contact_notes"]);
    expect(saved.traces.at(-1)?.ok).toBe(true);
    expect(saved.reply).toMatch(/agregué la nota/);
    expect(w.rows("contacts").some((c) => String(c.notes ?? "").includes(presets.cards[0].options[0].label))).toBe(true);
  });

  it("alta de un contacto nuevo y siguiente paso; horarios libres sin tarjeta", async () => {
    w = new World({ vertical: giro });
    const ask = await say("receptionist", "Quiero dar de alta a un contacto nuevo");
    expect(ask.tools).toEqual([]);
    expect(ask.reply).toMatch(/teléfono o correo/);
    const done = await say("receptionist", "Registra a Laura Pérez Soto, teléfono 55 9876 5432");
    expect(done.tools).toEqual(["search_contact", "create_contact"]);
    expect(done.cards[0].options.map((o) => o.label)).toEqual(["Ver su ficha", "Agregar una nota"]);
    expect(w.rows("contacts").some((c) => c.full_name === "Laura Pérez Soto")).toBe(true);

    const hours = await say("receptionist", "¿Qué horarios hay disponibles mañana?");
    expect(hours.tools).toEqual(["check_availability"]);
    expect(hours.reply).toMatch(/horarios? libres?/);
    expect(hours.cards).toEqual([]);
  });

  it("nombre sin acentos: encuentra al contacto aunque en la base lleve acento", async () => {
    w = new World({ vertical: giro });
    const target = names("contacts").find((n) => n !== n.normalize("NFD").replace(/[̀-ͯ]/g, ""));
    if (!target) return; // el giro no tiene nombres acentuados
    const plain = target.normalize("NFD").replace(/[̀-ͯ]/g, "");
    const r = await say("receptionist", `Busca la ficha de ${plain}`);
    expect(r.reply).toMatch(new RegExp(`^Ficha de ${target}`));
  });
});

describe.each(GIROS)("Seguimiento (%s)", (giro) => {
  it("prospectos sin respuesta: elige varios, elige la accion y se crean las tareas", async () => {
    w = new World({ vertical: giro });
    const a = await say("follow_up", "¿Qué prospectos llevan días sin respuesta?");
    expect(a.tools).toEqual(["find_stale_opportunities"]);
    if (a.cards.length === 0) {
      expect(a.reply).toMatch(/Todo al día/);
      return;
    }
    expect(a.cards[0].multi).toBe(true);
    const pick = a.cards[0].options.length > 1 ? [0, 1] : [0];
    const b = await say("follow_up", follow(a, pick));
    expect(b.tools).toEqual(["find_stale_opportunities"]);
    expect(b.cards[0].id).toBe("action");
    const before = w.rows("activities").filter((x) => x.type === "task").length;
    const c = await say("follow_up", follow(b, 0));
    expect(c.tools).toEqual(["find_stale_opportunities", ...Array(pick.length).fill("create_task")]);
    expect(c.reply).toMatch(/dejé/);
    expect(w.rows("activities").filter((x) => x.type === "task").length).toBe(before + pick.length);
  });

  it("recordatorio para un contacto elegido de la lista", async () => {
    w = new World({ vertical: giro });
    const a = await say("follow_up", "Programa un recordatorio de seguimiento");
    expect(a.cards[0].id).toBe("contact");
    const b = await say("follow_up", follow(a));
    expect(b.tools).toEqual(["search_contact", "set_reminder"]);
    expect(b.reply).toMatch(/programé/);
  });

  it("'Dale seguimiento...' conserva el comportamiento directo (sin preguntar)", async () => {
    w = new World({ vertical: giro });
    const r = await say("follow_up", "Dale seguimiento a los prospectos sin respuesta");
    expect(r.cards).toEqual([]);
    expect(r.tools[0]).toBe("find_stale_opportunities");
  });
});

describe.each(GIROS)("Analista (%s)", (giro) => {
  it("resumen ejecutivo: elige periodo; metricas y detenidas responden con cifras", async () => {
    w = new World({ vertical: giro });
    const ask = await say("analyst", "Genera el resumen ejecutivo");
    expect(ask.tools).toEqual([]);
    expect(labels(ask)).toEqual(["Hoy", "Últimos 7 días", "Últimos 30 días", "Últimos 90 días"]);

    const week = await say("analyst", follow(ask, 1));
    expect(week.tools).toEqual(["generate_briefing"]);
    expect(week.reply).toMatch(/Briefing de los últimos 7 días/);
    expect(week.cards[0].id).toBe("period");

    const today = await say("analyst", follow(ask, 0));
    expect(today.reply).toMatch(/^Briefing del último día/);
    expect(today.reply).not.toMatch(/últimos 1 días/);

    const metrics = await say("analyst", "¿Cómo va la conversión este mes?");
    expect(metrics.tools).toEqual(["get_org_metrics"]);
    expect(metrics.reply).toMatch(/Conversión histórica/);
    expect(metrics.reply).not.toMatch(/NaN|undefined|Infinity/);

    const stale = await say("analyst", "¿Qué oportunidades llevan días detenidas?");
    expect(stale.tools).toEqual(["find_stale_opportunities"]);
  });
});

describe("Mensajes de otro negocio no aparecen en el giro", () => {
  it.each(["restaurant", "real_estate", "professional_services"] as IndustryType[])("%s: ninguna respuesta de los flujos menciona servicios dentales", async (giro) => {
    w = new World({ vertical: giro });
    const outputs: string[] = [];
    for (const [agent, text] of [
      ["receptionist", "Hola"],
      ["sales", "Cotiza con 20% de descuento"],
      ["booking", "¿Qué disponibilidad hay mañana?"],
      ["follow_up", "¿Qué prospectos llevan días sin respuesta?"],
      ["analyst", "Genera el reporte de métricas del mes"],
    ] as Array<[SpecialistName, string]>) {
      const r = await say(agent, text);
      outputs.push(r.reply, ...r.cards.flatMap((c) => [c.prompt, ...c.options.map((o) => `${o.label} ${o.detail ?? ""}`)]));
    }
    expect(outputs.join("\n").match(DENTAL)?.[0]).toBeUndefined();
  });
});

describe.each(GIROS)("Sugerencias del catalogo (%s)", (giro) => {
  it("cada sugerencia de cada agente responde con contenido util (texto o tarjeta), sin pedir escribir a mano ni caer en el respaldo", async () => {
    w = new World({ vertical: giro });
    const { buildAgentCatalog } = await import("@/lib/agents/catalog");
    const { handleMessage } = await import("@/lib/agents/orchestrator");
    const { packFor } = await import("@/lib/industry/packs");
    const { FALLBACK_REPLY } = await import("@/lib/agents/runtime");
    for (const entry of buildAgentCatalog(packFor(giro).labels)) {
      for (const suggestion of entry.suggestions) {
        const out = await handleMessage(suggestion, {
          llm: new DemoLlmClient(),
          organizationId: DEMO_ORG_ID,
          db: w.db.asClient(),
          now: w.clock,
          ...(entry.id === "orchestrator" ? {} : { forceAgent: entry.id as SpecialistName }),
        });
        const where = `${giro} / ${entry.id} / "${suggestion}" -> ${out.agent}: ${out.reply}`;
        expect(out.reply, where).not.toBe(FALLBACK_REPLY);
        expect(out.reply, where).not.toMatch(/escr[ií]be|indica el nombre|no corresponde a mi/i);
        expect(out.reply.length, where).toBeGreaterThan(20);
        if (entry.id !== "orchestrator") expect(out.agent, where).toBe(entry.id);
        else expect(out.agent, where).toBe(({ "Cotiza": "sales", "¿Qué d": "booking", "Dame e": "analyst", "¿Qué p": "follow_up" } as Record<string, string>)[suggestion.slice(0, 6)]);
      }
    }
  });
});
