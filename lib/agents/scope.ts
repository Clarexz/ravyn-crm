// Alcance de los agentes: deteccion determinista de preguntas ajenas al negocio (clima, noticias, chistes...).
// Conservadora: solo marca temas claramente externos; cualquier palabra de negocio la anula.

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,;:"()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Vocabulario del negocio: si aparece, la peticion se atiende aunque mencione "hoy" o un numero.
const BUSINESS = /\b(cita|citas|reserv\w*|agenda\w*|cotiz\w*|presupuesto\w*|descuento|cliente\w*|paciente\w*|comensal\w*|prospecto\w*|contacto\w*|oportunidad\w*|venta\w*|seguimiento|recordatorio\w*|tarea\w*|reporte\w*|metrica\w*|resumen|briefing|mesa\w*|propiedad\w*|visita\w*|servicio\w*|tratamiento\w*|disponibilidad|horario\w*|cancel\w*|reprogram\w*|alta|registr\w*)\b/;

const OFF_TOPIC: RegExp[] = [
  /\b(clima|pronostico|temperatura|lloviendo|llover|llovera|tiempo que hace|va a llover)\b/,
  /\bque tiempo (hace|va a hacer|hara)\b/,
  /\b(noticias|noticia del dia|ultimas noticias|titulares)\b/,
  /\b(chiste|chistes|adivinanza|poema|poesia|cancion|letra de)\b/,
  /\b(receta de|como cocinar|como preparar (un|una|el|la))\b/,
  /\b(futbol|partido de|quien gano|quien va ganando|marcador|resultado del partido|nba|mundial)\b/,
  /\bcapital de\b/,
  /\b(traduce|traducir|traduccion|how to say|como se dice)\b/,
  /\b(horoscopo|signo zodiacal|loteria|bitcoin|precio del dolar|tipo de cambio)\b/,
  /\b(quien es el presidente|quien fue|quien descubrio|en que ano|cuantos habitantes)\b/,
  /\b(cuanto es \d|resuelve (esta|la) ecuacion|raiz cuadrada)\b/,
  /\b(escribeme un (cuento|ensayo|poema)|cuentame un cuento)\b/,
];

export function isOffTopic(text: string): boolean {
  const n = normalize(text);
  if (!n) return false;
  if (BUSINESS.test(n)) return false;
  return OFF_TOPIC.some((re) => re.test(n));
}
