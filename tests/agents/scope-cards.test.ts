import { describe, expect, it } from "vitest";
import { encodeCards, extractCards, fillTemplate, OFF_TOPIC_REPLY, type ChoiceCard } from "@/lib/agents/chatCards";
import { isOffTopic } from "@/lib/agents/scope";

describe("isOffTopic", () => {
  it.each(["Cual es el clima de hoy?", "¿Cuál es el clima de hoy?", "cual es el clima de hoy", "Cuéntame un chiste", "¿Quién ganó el partido de ayer?", "Dime las noticias", "Traduce esto al inglés", "capital de Francia"])(
    "marca %s",
    (t) => expect(isOffTopic(t)).toBe(true),
  );
  it.each(["Agenda de hoy", "Reservación para 4 personas hoy", "Cotiza un blanqueamiento con 20% de descuento", "Hola", "Resumen del día", "Cancela la cita del clima", "precio del servicio"])(
    "no marca %s",
    (t) => expect(isOffTopic(t)).toBe(false),
  );
  it("tiene respuesta fija", () => expect(OFF_TOPIC_REPLY).toContain("no relacionadas a tu negocio"));
});

describe("chatCards", () => {
  const card: ChoiceCard = { kind: "choice", id: "c1", prompt: "¿A quién?", options: [{ id: "1", label: "Ana" }, { id: "2", label: "Luis" }], replyTemplate: "Cotiza para {label}" };
  it("ida y vuelta", () => {
    const { text, cards } = extractCards(`Elige uno.\n${encodeCards([card])}`);
    expect(text).toBe("Elige uno.");
    expect(cards).toEqual([card]);
  });
  it("sin bloque o bloque roto no lanza", () => {
    expect(extractCards("hola")).toEqual({ text: "hola", cards: [] });
    expect(extractCards("x [[ravyn:cards {mal]] y").cards).toEqual([]);
    expect(extractCards("x [[ravyn:cards {").cards).toEqual([]);
  });
  it("fillTemplate une varias opciones", () => {
    expect(fillTemplate("Para {label}", card.options)).toBe("Para Ana, Luis");
    expect(fillTemplate("id {id}", [card.options[1]])).toBe("id 2");
  });
});
