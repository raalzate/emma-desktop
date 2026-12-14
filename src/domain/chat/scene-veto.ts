/**
 * Veto del turno (Verify del agente de escena), con su motivo (#406).
 *
 * El "why": el validador devolvía sólo sí/no, así que cuando dos generaciones
 * seguidas caían y la persona respondía con la frase de recuperación no había
 * forma de saber qué las tumbó. Aquí el veto se nombra, y de paso se corrige el
 * falso positivo que el banco mostró: «Is the demo still at 2 PM?» → «The demo
 * is at 10 AM, not 2 PM» se vetaba por mencionar las 2 PM, que es justo la hora
 * que el aprendiz acaba de decir. Citar su hora para corregirla no es inventar
 * una. Y seguir lo que el aprendiz acaba de decir no es re-preguntar.
 * Dominio puro.
 */

import { extractTimes } from "@/domain/chat/scene-highlights";
import { isReaskingCovered, type SceneState } from "@/domain/chat/scene-state";

export type SceneVeto = "reask-covered" | "time-drift";

export interface SceneVetoContext {
  state: SceneState | null;
  /** Hechos generados de la escena; "" si no hay contra qué comparar. */
  facts: string;
  /** Mensaje del aprendiz en este turno: sus horas se pueden citar. */
  learnerMessage: string;
  /** Ítem cubierto sobre el que Decide ordenó profundizar (ver `isReaskingCovered`). */
  deepeningOn?: string;
}

function driftsFromFacts(reply: string, facts: string, learnerMessage: string): boolean {
  const fixed = extractTimes(facts);
  if (fixed.length === 0) return false;
  const allowed = new Set([...fixed, ...extractTimes(learnerMessage)]);
  return extractTimes(reply).some((t) => !allowed.has(t));
}

const STOP = new Set([
  "that", "this", "with", "what", "when", "where", "which", "have", "your", "about", "from",
  "they", "them", "then", "there", "will", "would", "could", "should", "been", "were", "those", "these",
]);

function contentWords(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)));
}

/**
 * La pregunta retoma lo que el aprendiz ACABA de decir (dos palabras de
 * contenido en común). Eso es escuchar, no re-preguntar: en el banco, tras «I
 * added unit tests for the new validation rules», el veto tumbaba «What edge
 * cases are those validation rules designed to catch?» por la palabra «tests».
 */
function followsUpLearner(reply: string, learnerMessage: string): boolean {
  const said = contentWords(learnerMessage);
  if (said.size < 2) return false;
  const questions = (reply.match(/[^.!?…]+\?/g) ?? []).join(" ");
  const shared = [...contentWords(questions)].filter((w) => said.has(w));
  return shared.length >= 2;
}

/** Motivo por el que el agente rechaza la respuesta, o `null` si la acepta. */
export function sceneVeto(reply: string, context: SceneVetoContext): SceneVeto | null {
  const reasks = isReaskingCovered(reply, context.state, { deepeningOn: context.deepeningOn });
  if (reasks && !followsUpLearner(reply, context.learnerMessage)) return "reask-covered";
  if (driftsFromFacts(reply, context.facts, context.learnerMessage)) return "time-drift";
  return null;
}
