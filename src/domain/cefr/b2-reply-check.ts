/**
 * Estilo B2 (`LEVEL_STYLE.B2`): inglés profesional natural, con condicionales,
 * phrasal verbs y algún modismo. El verificador sólo cuida lo que sigue siendo
 * regla a este nivel: es un turno hablado (no un monólogo), en inglés, sin
 * corregir al aprendiz ni salirse del personaje. Que el registro NO quede por
 * debajo de B2 lo mide el juez LLM de `evals/b2/`, no una lista de palabras.
 */

import {
  checkReplyStyle,
  type ReplyStyleCheck,
  type ReplyStyleRules,
} from "@/domain/cefr/reply-style-check";

export const B2_RULES: ReplyStyleRules = {
  maxSentences: 3,
  maxWordsPerSentence: 30,
  maxQuestions: 2,
  forbiddenExpressions: [],
};

/** Evalúa una respuesta contra el estilo B2. */
export function checkB2Reply(reply: string): ReplyStyleCheck {
  return checkReplyStyle(reply, B2_RULES);
}
