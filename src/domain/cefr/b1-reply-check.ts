/**
 * Estilo B1 (`LEVEL_STYLE.B1`): vocabulario profesional cotidiano con tiempos
 * variados; un phrasal verb o un modismo común de vez en cuando se toleran. El
 * verificador cuida que siga siendo un turno hablado y manejable para un nivel
 * intermedio: oraciones de largo medio y una sola pregunta. Que el registro no
 * quede por debajo ni por encima de B1 lo mide el juez LLM de `evals/b1/`.
 */

import {
  checkReplyStyle,
  type ReplyStyleCheck,
  type ReplyStyleRules,
} from "@/domain/cefr/reply-style-check";

export const B1_RULES: ReplyStyleRules = {
  maxSentences: 3,
  maxWordsPerSentence: 25,
  maxQuestions: 1,
  forbiddenExpressions: [],
};

/** Evalúa una respuesta contra el estilo B1. */
export function checkB1Reply(reply: string): ReplyStyleCheck {
  return checkReplyStyle(reply, B1_RULES);
}
