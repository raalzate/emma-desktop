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

/**
 * Inglés de principiante a propósito (#402): la frase es la misma para todos
 * los niveles y un A1 también la recibe. «Got it», «a bit» o «Go on» no pasan
 * su verificador; una línea llana suena natural en cualquier nivel.
 * El banco las cuenta como recuperación (`scripts/eval-simulacion-metricas.mjs`).
 */
export const CONTINUATIONS: readonly string[] = [
  "Okay. Tell me more, please.",
  "I see. Please continue.",
  "Okay. What else?",
];

/** Continuación que NO repite el último turno de la persona. */
export function neutralContinuation(lastAssistantTurn: string): string {
  const last = lastAssistantTurn.trim();
  return CONTINUATIONS.find((c) => c !== last) ?? CONTINUATIONS[0];
}
