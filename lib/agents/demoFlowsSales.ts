// Flujos de demo del agente de Ventas: cotizar con o sin descuento, abrir una oportunidad y avanzarla de etapa.
// Cuando falta un dato que se elige de una lista (cliente, servicio, descuento, oportunidad, etapa) responde con tarjetas.
import {
  catalogOf, callTools, choice, contactListReply, contactsOf, extractAmount, extractName, extractPercent, itemOptions, laEl, lc, last,
  matchItems, money, normalize, quotedIn, reply, resolveContact, special, trimEnd, type FlowCtx, type Row,
} from "@/lib/agents/demoKit";
import type { LlmResponse } from "@/lib/agents/llm";
import { DISCOUNT_APPROVAL_THRESHOLD } from "@/lib/agents/tools/sales_tools";
import { STAGE_LABELS, isStage, type Stage } from "@/lib/pipeline/stages";

export function salesFlow(c: FlowCtx): LlmResponse {
  const { n } = c;
  const moveVerb = /\b(mueve|mover|avanza|avanzar|pasa|pasar|cierra|cerrar|marca|marcar|etapa)\b/.test(n);
  const quoteWord = /(cotiz|descuento|propuesta|presupuesto|oferta|abre|abrir|crea|nueva oportunidad|precio)/.test(n);
  const listIntent = /\b(muestra|muestrame|lista|listar|cuales|que|ver|revisa|como va)\b/.test(n) && /\b(oportunidades?|pipeline|embudo|operaciones|eventos)\b/.test(n);
  return moveVerb || (listIntent && !quoteWord) ? moveFlow(c) : quoteFlow(c);
}

// ---------- cotizar / abrir oportunidad ----------

function quoteFlow(c: FlowCtx): LlmResponse {
  const { text, clean, n, history, pack } = c;
  const name = extractName(clean);
  const amount = extractAmount(clean);
  const pct = extractPercent(clean);
  const base = trimEnd(text);
  const contactNoun = lc(pack.labels.contact.singular);

  if (history.length === 0) {
    const contactCall = name ? { name: "search_contact", input: { query: name, limit: 5 } } : { name: "search_contact", input: { limit: 6 } };
    // El servicio solo se resuelve cuando ya hay un cliente y el mensaje no trae un monto explicito.
    return callTools(history, name && amount === undefined ? [contactCall, { name: "search_catalog", input: { limit: 10 } }] : [contactCall]);
  }

  const created = last(history, "create_opportunity");
  if (created) {
    const s = special(created);
    if (s) return reply(withLimitNote(s, pct));
    const opp = (created.result as { ok: true; data: { opportunity?: Row } }).data.opportunity ?? {};
    const pctNote = pct && pct > 0 ? ` con ${pct}% de descuento` : "";
    return reply(`Listo: creé la oportunidad "${String(opp.title)}" por ${money(opp.value)}${pctNote}. Ya aparece en tu embudo.`);
  }

  const search = history.find((e) => e.name === "search_contact");
  if (!name) {
    return contactListReply(
      c,
      search,
      `Con gusto. Primero elige ${laEl(pack.labels.contact.singular)} al que va dirigida.`,
      `¿Para qué ${contactNoun} es esta ${lc(pack.labels.budget.singular)}?`,
      `${base} para {label}`,
      `Todavía no hay ${lc(pack.labels.contact.plural)} registrados. Pídele a la recepcionista que dé de alta al primero.`,
    );
  }

  const step = resolveContact(c, name, (label) => `${base.replace(name, label)}`, `Elige ${laEl(pack.labels.contact.singular)} correcto.`);
  if (step.response) return step.response;
  const contact = step.contact;
  const contactName = String(contact.full_name);

  // Servicio / producto: del monto explicito, de lo que mencione el mensaje o de una lista del catalogo.
  let item: { id: string; name: string; price: number } | undefined;
  if (amount === undefined) {
    const items = catalogOf(last(history, "search_catalog"));
    if (items.length > 0) {
      const matches = matchItems(clean, items);
      if (matches.length === 1) item = matches[0];
      else {
        const shown = matches.length > 1 ? matches : items;
        return reply(`Perfecto, ${contactName}. ¿Qué ${lc(pack.labels.item.singular)} le cotizo?`, [
          choice({
            id: "item",
            prompt: `Elige ${laEl(pack.labels.item.singular)} a cotizar`,
            options: itemOptions(shown),
            replyTemplate: `${base.replace(name, contactName)} ({label})`,
          }),
        ]);
      }
    }
  }

  // Descuento pedido sin porcentaje: se elige (los de mas de 10% requieren aprobacion de un administrador).
  if (/descuento/.test(n) && pct === undefined) {
    return reply(`Entendido. ¿Qué descuento aplico${item ? ` a ${item.name}` : ""}?`, [
      choice({
        id: "discount",
        prompt: "Elige el descuento",
        options: [5, 10, 15, 20].map((p) => ({
          id: String(p),
          label: `${p}%`,
          detail: p > DISCOUNT_APPROVAL_THRESHOLD ? "Requiere aprobación" : "Lo aplico directo",
        })),
        replyTemplate: `${base.replace(name, contactName)} con {label} de descuento`,
        customInput: { placeholder: "Escribe otro porcentaje", kind: "percent" },
      }),
    ]);
  }

  const value = amount ?? item?.price;
  return callTools(history, [
    {
      name: "create_opportunity",
      input: {
        contact_id: contact.id,
        title: item ? `Propuesta de ${item.name} para ${contactName}` : `Propuesta para ${contactName}`,
        ...(value !== undefined ? { value } : {}),
        ...(pct !== undefined && pct > 0 ? { discount_percent: pct } : {}),
        notes: `Solicitud recibida: ${text.slice(0, 300)}`,
      },
    },
  ]);
}

function withLimitNote(pending: string, pct: number | undefined): string {
  return pct !== undefined && pct > DISCOUNT_APPROVAL_THRESHOLD
    ? `${pending} Un descuento mayor a ${DISCOUNT_APPROVAL_THRESHOLD}% solo lo puede autorizar un administrador.`
    : pending;
}

// ---------- mover una oportunidad de etapa ----------

type OppRow = { id: string; title: string; stage: string; value: number; contact: string };

const STAGE_WORDS: Array<[RegExp, Stage]> = [
  [/ganad|\bgano\b|cerrad/, "won"],
  [/perdid|\bperdi/, "lost"],
  [/negociaci/, "negotiation"],
  [/propuesta/, "proposal"],
  [/calificad/, "qualified"],
  [/contactad/, "contacted"],
  [/\blead\b|prospecto nuevo/, "lead"],
];

function stageIn(text: string): Stage | null {
  const n = normalize(text);
  for (const [re, stage] of STAGE_WORDS) if (re.test(n)) return stage;
  return null;
}

function oppsOf(contacts: Row[]): OppRow[] {
  return contacts.flatMap((ct) =>
    ((ct.opportunities as Row[] | undefined) ?? []).map((o) => ({
      id: String(o.id),
      title: String(o.title),
      stage: String(o.stage),
      value: Number(o.value ?? 0),
      contact: String(ct.full_name),
    })),
  );
}

const stageLabel = (s: string): string => (isStage(s) ? STAGE_LABELS[s] : s);

function moveFlow(c: FlowCtx): LlmResponse {
  const { text, clean, n, history, pack } = c;
  const quoted = quotedIn(text);
  const rawName = quoted ? null : extractName(clean);
  const name = rawName && !stageIn(rawName) ? rawName : null;
  const moving = /\b(mueve|mover|avanza|avanzar|pasa|pasar|cierra|cerrar|marca|marcar)\b/.test(n);
  const stage = stageIn(clean);
  const pipeline = lc(pack.labels.pipeline.singular);

  if (history.length === 0) {
    return callTools(history, [{ name: "search_contact", input: name ? { query: name, has: "opportunity", limit: 5 } : { has: "opportunity", limit: 8 } }]);
  }

  const moved = last(history, "update_stage");
  const search = history.find((e) => e.name === "search_contact");
  const opps = oppsOf(contactsOf(search));
  if (moved) {
    const s = special(moved);
    if (s) return reply(s);
    const d = (moved.result as { ok: true; data: { changed?: boolean; from?: string; to?: string; opportunity?: Row } }).data;
    const title = String(d.opportunity?.title ?? opps.find((o) => o.id === (moved.input as { opportunity_id?: string }).opportunity_id)?.title ?? "la oportunidad");
    return reply(d.changed ? `Listo: moví "${title}" de ${stageLabel(String(d.from))} a ${stageLabel(String(d.to))}.` : `"${title}" ya estaba en ${stageLabel(String(d.to))}; no hice cambios.`);
  }
  const err = special(search);
  if (err) return reply(err);

  const target = quoted ? opps.find((o) => normalize(o.title) === normalize(quoted)) ?? opps.find((o) => normalize(o.title).includes(normalize(quoted))) : undefined;
  const open = opps.filter((o) => o.stage !== "won" && o.stage !== "lost");

  if (target && moving && stage) {
    return callTools(history, [{ name: "update_stage", input: { opportunity_id: target.id, stage, reason: "Cambio solicitado desde el chat de Ventas" } }]);
  }
  if (target) {
    const options = (["qualified", "proposal", "negotiation", "won", "lost"] as Stage[])
      .filter((s) => s !== target.stage)
      .map((s) => ({ id: s, label: STAGE_LABELS[s], detail: s === "won" || s === "lost" ? "Requiere aprobación de un administrador" : undefined }));
    return reply(`"${target.title}" está en ${stageLabel(target.stage)}. ¿A qué etapa la muevo?`, [
      choice({ id: "stage", prompt: "Elige la nueva etapa", options, replyTemplate: `Mueve la oportunidad "${target.title}" a {label}` }),
    ]);
  }

  // Sin oportunidad concreta: se listan (filtradas por la etapa que menciona la consulta) para elegir una.
  const pool = !moving && stage ? opps.filter((o) => o.stage === stage) : open.length > 0 ? open : opps;
  if (pool.length === 0) {
    return reply(`No hay ${lc(pack.labels.pipeline.plural)} ${!moving && stage ? `en ${stageLabel(stage)}` : "en curso"} por ahora.`);
  }
  const shown = pool.slice(0, 6);
  const lines = shown.map((o) => `• ${o.title}: ${o.contact} · ${stageLabel(o.stage)} · ${money(o.value)}`);
  const title = moving && stage ? `¿Cuál ${pipeline} muevo a ${stageLabel(stage)}?` : `¿Cuál ${pipeline} quieres avanzar?`;
  return reply(`${!moving && stage ? `${pack.labels.pipeline.plural} en ${stageLabel(stage)}` : `Estos son tus ${lc(pack.labels.pipeline.plural)} en curso`}:\n${lines.join("\n")}`, [
    choice({
      id: "opportunity",
      prompt: title,
      options: shown.map((o) => ({ id: o.id, label: o.title, detail: `${o.contact} · ${stageLabel(o.stage)} · ${money(o.value)}` })),
      replyTemplate: moving && stage ? `Mueve la oportunidad "{label}" a ${STAGE_LABELS[stage]}` : `Mueve la oportunidad "{label}"`,
    }),
  ]);
}
