/**
 * Estilo A1 (`LEVEL_STYLE.A1`): frases muy cortas, sin modismos ni phrasal
 * verbs, nunca en español. EMMA_BASE pide 1–2 oraciones; se tolera una de
 * cortesía.
 */

import {
  BASIC_COLLOQUIALISMS,
  checkReplyStyle,
  OFFICE_IDIOMS,
  OFFICE_PHRASAL_VERBS,
  type ReplyStyleCheck,
  type ReplyStyleMetrics,
  type ReplyStyleRules,
  type ReplyStyleViolation,
} from "@/domain/cefr/reply-style-check";

export type A1Violation = ReplyStyleViolation;
export type A1ReplyMetrics = ReplyStyleMetrics;
export type A1ReplyCheck = ReplyStyleCheck;

export const A1_RULES: ReplyStyleRules = {
  maxSentences: 3,
  maxWordsPerSentence: 15,
  maxQuestions: 1,
  // «so far» delata el presente perfecto («What have you tried so far?»).
  forbiddenExpressions: [...OFFICE_IDIOMS, ...OFFICE_PHRASAL_VERBS, ...BASIC_COLLOQUIALISMS, "so far"],
};

/** Evalúa una respuesta contra el estilo A1. */
export function checkA1Reply(reply: string): A1ReplyCheck {
  return checkReplyStyle(reply, A1_RULES);
}
