/**
 * Estilo C1 (`LEVEL_STYLE.C1`): inglés rico, idiomático y rápido. Aquí nada de
 * vocabulario se prohíbe; lo único que sigue siendo regla es que es un turno
 * hablado (no un párrafo), en inglés, sin corregir al aprendiz ni salirse del
 * personaje. Que el registro NO quede por debajo de C1 lo mide el juez LLM de
 * `evals/c1/`, no una lista de palabras.
 */

import {
  checkReplyStyle,
  type ReplyStyleCheck,
  type ReplyStyleRules,
} from "@/domain/cefr/reply-style-check";

export const C1_RULES: ReplyStyleRules = {
  maxSentences: 3,
  maxWordsPerSentence: 35,
  maxQuestions: 2,
  forbiddenExpressions: [],
};

/** Evalúa una respuesta contra el estilo C1. */
export function checkC1Reply(reply: string): ReplyStyleCheck {
  return checkReplyStyle(reply, C1_RULES);
}
