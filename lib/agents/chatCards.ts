// Contrato de las tarjetas interactivas del chat de agentes (demo y real). Sin dependencias de servidor.
// El agente (demoLlm o un LLM real) puede terminar su respuesta con un bloque
//   [[ravyn:cards {"cards":[...]}]]
// que el orquestador separa del texto (extractCards) y la API entrega como `cards`.
// El cliente las pinta debajo del mensaje; elegir una opcion envia un mensaje de seguimiento al mismo agente.

export type ChoiceOption = { id: string; label: string; detail?: string };

// Lista para elegir (p. ej. el paciente de una cotizacion). Al confirmar, el cliente envia `replyTemplate`
// con {label} y {id} sustituidos por la opcion elegida (o las elegidas, unidas por ", ", si multi).
export type ChoiceCard = {
  kind: "choice";
  id: string;
  prompt: string;
  multi?: boolean;
  options: ChoiceOption[];
  replyTemplate: string;
  confirmLabel?: string;
  // Opcion extra con un input libre (p. ej. "Escribe tu propia nota"); su texto sustituye a {label}.
  // kind "percent": solo admite 0-100 y se envia como "N%".
  customInput?: { placeholder: string; kind?: "percent" };
};

export type ChatCard = ChoiceCard;

const OPEN = "[[ravyn:cards ";
const CLOSE = "]]";

export function encodeCards(cards: ChatCard[]): string {
  return `${OPEN}${JSON.stringify({ cards })}${CLOSE}`;
}

function isChoice(c: unknown): c is ChoiceCard {
  if (!c || typeof c !== "object") return false;
  const x = c as Record<string, unknown>;
  return (
    x.kind === "choice" &&
    typeof x.id === "string" &&
    typeof x.prompt === "string" &&
    typeof x.replyTemplate === "string" &&
    Array.isArray(x.options) &&
    x.options.every((o) => o && typeof (o as ChoiceOption).id === "string" && typeof (o as ChoiceOption).label === "string")
  );
}

// Separa el texto visible de las tarjetas. Nunca lanza: un bloque ilegible se descarta.
export function extractCards(reply: string): { text: string; cards: ChatCard[] } {
  const start = reply.indexOf(OPEN);
  if (start === -1) return { text: reply, cards: [] };
  const end = reply.indexOf(CLOSE, start);
  if (end === -1) return { text: reply.slice(0, start).trim(), cards: [] };
  const text = `${reply.slice(0, start)}${reply.slice(end + CLOSE.length)}`.trim();
  try {
    const parsed = JSON.parse(reply.slice(start + OPEN.length, end)) as { cards?: unknown[] };
    return { text, cards: (parsed.cards ?? []).filter(isChoice) };
  } catch {
    return { text, cards: [] };
  }
}

export function fillTemplate(template: string, picked: ChoiceOption[]): string {
  return template
    .replaceAll("{label}", picked.map((p) => p.label).join(", "))
    .replaceAll("{id}", picked.map((p) => p.id).join(", "));
}

// Pregunta fuera del negocio ("¿Cuál es el clima de hoy?"): respuesta fija de todos los agentes.
export const OFF_TOPIC_REPLY = "Lo siento, no te puedo ayudar con preguntas no relacionadas a tu negocio.";
