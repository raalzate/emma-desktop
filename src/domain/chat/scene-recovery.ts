/**
 * Continuación neutral cuando las dos generaciones del turno salieron
 * inválidas (T7 de #323).
 *
 * El "why": la recuperación anterior retomaba «la pregunta abierta» («Sorry,
 * let me put it another way — what did you do yesterday?») justo cuando el
 * aprendiz ACABABA de contestarla: se leía como que la persona no escuchó. Y
 * las variantes en personaje eran del standup («anything blocking you?») aunque
 * la escena fuera otra. Una continuación neutral acusa recibo y devuelve el
 * turno sin re-preguntar ni declarar amnesia, en cualquier escena. Dominio puro.
 */

/** Habla natural: desde B1 la persona no simplifica. */
const NATURAL: readonly string[] = [
  "Got it. Tell me a bit more about that.",
  "Okay, I see. Go on.",
  "Right, that makes sense. What else?",
];

/**
 * Inglés de principiante (#402): «Got it», «a bit» o «Go on» no pasan el
 * verificador de A1. Sólo para A1 y A2: en B1 o B2 esta versión suena a libro
 * de texto y el juez de registro la reprobó (#405).
 */
const PLAIN: readonly string[] = [
  "Okay. Tell me more, please.",
  "I see. Please continue.",
  "Okay. What else?",
];

const PLAIN_LEVELS = new Set(["A1", "A2"]);

/** Todas las continuaciones: el banco las cuenta como recuperación. */
export const ALL_CONTINUATIONS: readonly string[] = [...NATURAL, ...PLAIN];

/** Continuación que NO repite el último turno de la persona, al nivel del aprendiz. */
export function neutralContinuation(lastAssistantTurn: string, level?: string): string {
  const lines = level !== undefined && PLAIN_LEVELS.has(level) ? PLAIN : NATURAL;
  const last = lastAssistantTurn.trim();
  return lines.find((c) => c !== last) ?? lines[0];
}
