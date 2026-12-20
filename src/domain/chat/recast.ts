/**
 * Recast: devolver la forma correcta dentro de la respuesta de la persona.
 *
 * El "why": la corrección silenciosa se entrega al final de la sesión, lejos del
 * momento en que se produjo el error. La práctica deliberada exige feedback
 * inmediato (Ericsson), y en conversación el vehículo que no rompe la inmersión
 * es la reformulación natural (recast, Long): el interlocutor repite la idea bien
 * dicha como si fueran sus propias palabras, sin señalar la falta ni cambiar de
 * idioma (Artículo 9). Dominio puro: produce texto de directiva, no llama a nada.
 */

import { isActionableCorrection, type SilentError } from "./silent-error";

/** Correcciones de un turno, listas para el recast del siguiente. */
export interface PendingRecast {
  turn: number;
  errors: SilentError[];
}

/**
 * Correcciones que puede usar el turno `turn`: sólo las del turno anterior.
 * La directiva diferida dice «their previous line»; si la gramática de un turno
 * terminó tarde, su corrección es de hace dos turnos y se descarta.
 */
export function recastForTurn(pending: PendingRecast | null, turn: number): SilentError[] {
  if (!pending || pending.turn !== turn - 1) return [];
  return pending.errors;
}

/**
 * Directiva de recast para el turno actual a partir de los errores capturados.
 * Usa la corrección REAL más reciente; cadena vacía si no hay ninguna.
 */
export function buildRecastCue(
  errors: readonly SilentError[],
  options: { deferred?: boolean } = {},
): string {
  const usable = errors.filter(isActionableCorrection);
  const latest = usable[usable.length - 1];
  if (!latest) return "";
  // Diferido (T9 de #323): la gramática corre después de la respuesta, así que
  // la corrección llega un turno tarde y se refiere a su línea anterior.
  const which = options.deferred ? "their previous line" : "their last line";
  return (
    `RECAST — ${which} had a slip. Work this corrected phrasing into your ` +
    `own reply as if you were echoing their point back ("so you're …", "right, ` +
    `you …"), naturally and in character. NEVER mention grammar, never correct ` +
    `them explicitly, never switch language. Correct phrasing: "${latest.corrected.trim()}"`
  );
}
