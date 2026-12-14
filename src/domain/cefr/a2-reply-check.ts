/**
 * Estilo A2 (`LEVEL_STYLE.A2`): oraciones cortas con vocabulario cotidiano;
 * pasado simple y futuro permitidos; sin modismos (redacción literal). A
 * diferencia de A1, los phrasal verbs comunes se toleran y la oración puede
 * ser algo más larga.
 */

import {
  BASIC_COLLOQUIALISMS,
  checkReplyStyle,
  OFFICE_IDIOMS,
  type ReplyStyleCheck,
  type ReplyStyleRules,
} from "@/domain/cefr/reply-style-check";

export const A2_RULES: ReplyStyleRules = {
  maxSentences: 3,
  maxWordsPerSentence: 20,
  maxQuestions: 1,
  forbiddenExpressions: [...OFFICE_IDIOMS, ...BASIC_COLLOQUIALISMS],
};

/** Evalúa una respuesta contra el estilo A2. */
export function checkA2Reply(reply: string): ReplyStyleCheck {
  return checkReplyStyle(reply, A2_RULES);
}
