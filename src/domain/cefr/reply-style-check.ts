/**
 * Verificador determinista del estilo de una respuesta de la persona según el
 * nivel CEFR del aprendiz.
 *
 * Traduce a métricas medibles lo que `LEVEL_STYLE` le pide al modelo (largo de
 * oraciones, expresiones prohibidas, nunca en español) más las reglas base de la
 * escena (no corregir, no revelarse IA). Cada nivel aporta sus umbrales
 * (`a1-reply-check.ts`, `a2-reply-check.ts`); lo usan los evals de promptfoo
 * (`evals/`) como aserción barata antes del juez LLM.
 */

import { hasIdentityLeak } from "@/domain/chat/identity-guard";
import { hasNonLatinScript } from "@/domain/chat/sanitize-reply";

export type ReplyStyleViolation =
  | "empty"
  | "too-many-sentences"
  | "sentence-too-long"
  | "multiple-questions"
  | "not-english"
  | "idiom-or-phrasal"
  | "identity-leak"
  | "corrects-learner";

export interface ReplyStyleMetrics {
  sentences: number;
  maxWordsPerSentence: number;
  /** Cosas que pregunta el turno (una pregunta doble cuenta dos). */
  questions: number;
  idioms: string[];
}

export interface ReplyStyleCheck {
  ok: boolean;
  violations: ReplyStyleViolation[];
  metrics: ReplyStyleMetrics;
}

/** Umbrales de un nivel: cuántas oraciones, qué largo y qué expresiones prohíbe. */
export interface ReplyStyleRules {
  maxSentences: number;
  maxWordsPerSentence: number;
  /** Tope de preguntas por turno; un aprendiz básico no contesta dos a la vez. */
  maxQuestions: number;
  forbiddenExpressions: readonly string[];
}

/** Modismos de oficina: ningún nivel básico (A1–A2) los entiende literal. */
export const OFFICE_IDIOMS = [
  "circle back", "touch base", "sync up", "loop in",
  "on the same page", "piece of cake", "hit the ground running", "ballpark",
  "get the ball rolling", "keep me posted", "under the weather", "heads up",
  "fair point",
] as const;

/**
 * Coloquialismos cortos que un principiante lee literal (#402): pasan el tope
 * de palabras, así que sin lista el verificador no los veía. A1 y A2.
 */
export const BASIC_COLLOQUIALISMS = [
  "got it", "hot topic", "have a good one", "on your mind", "i hear you",
  "cool stuff", "big move", "see you around", "take away from", "tricky",
] as const;

/** Phrasal verbs de oficina: A1 los prohíbe; desde A2 se toleran. */
export const OFFICE_PHRASAL_VERBS = [
  "figure out", "catch up", "wrap up", "come up with", "look into", "run into",
  "put off", "follow up", "bring up", "go over", "set up",
] as const;

// Tildes y signos de apertura delatan español; la "é" queda fuera por "café".
const SPANISH_CHARS = /[¿¡ñáíóú]/i;
// Palabras frecuentes del español que no existen en inglés (sin "no", "a", "me").
const SPANISH_WORDS = new Set([
  "hola", "gracias", "entiendo", "puedes", "que", "como", "estas", "esta",
  "pero", "porque", "bueno", "tambien", "trabajo", "hoy", "ayer", "favor",
  "usted", "tienes", "hacer", "haces", "repetir", "ayuda", "dime", "eres",
  "muy", "bien", "donde", "cuando", "nosotros", "claro", "ayudo", "eso",
]);

const CORRECTION_PATTERNS = [
  /\byou should say\b/i,
  /\bthe correct (?:way|form|word|sentence)\b/i,
  /\bit'?s better to say\b/i,
  /\binstead of ["“']/i,
];

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function wordsOf(text: string): string[] {
  return text.match(/[\p{L}\p{N}'’-]+/gu) ?? [];
}

// «..., and what happened?»: segunda pregunta pegada a la primera. «or» queda
// fuera («A or B?» es una pregunta con dos opciones) y «but» también («..., but
// how do you use it?» pregunta una sola cosa).
// El lookbehind exige texto antes: «And who…» al inicio de la oración es una
// pregunta sola, no una pegada.
const JOINED_QUESTION =
  /(?<=\S\s)and\s+(?:what|how|why|when|where|who|which|do|does|did|is|are|can|could|will|would)\b/gi;
// Coletilla de confirmación («..., right?»): no pide información nueva.
const TAG_QUESTION = /,["”'’]?\s*(?:right|huh|no|yeah|eh|is(?:n't| not) it|do(?:n't| not) you)\?$/i;

/** Cuántas cosas pregunta un turno: oraciones con «?» más las preguntas pegadas. */
export function countQuestions(text: string): number {
  return splitSentences(text)
    .filter((s) => s.endsWith("?") && !TAG_QUESTION.test(s))
    .reduce((n, s) => n + 1 + (s.match(JOINED_QUESTION)?.length ?? 0), 0);
}

function looksSpanish(text: string): boolean {
  if (SPANISH_CHARS.test(text)) return true;
  return wordsOf(text).some((w) => SPANISH_WORDS.has(w.toLowerCase()));
}

function expressionsIn(text: string, expressions: readonly string[]): string[] {
  const lower = text.toLowerCase();
  return expressions.filter((e) => new RegExp(`\\b${e}\\b`).test(lower));
}

/** Evalúa una respuesta contra los umbrales de un nivel. */
export function checkReplyStyle(reply: string, rules: ReplyStyleRules): ReplyStyleCheck {
  const text = reply.trim();
  const sentences = splitSentences(text);
  const maxWordsPerSentence = Math.max(0, ...sentences.map((s) => wordsOf(s).length));
  const idioms = expressionsIn(text, rules.forbiddenExpressions);
  const questions = countQuestions(text);
  const metrics: ReplyStyleMetrics = { sentences: sentences.length, maxWordsPerSentence, questions, idioms };
  if (!text) return { ok: false, violations: ["empty"], metrics };

  const violations: ReplyStyleViolation[] = [];
  if (sentences.length > rules.maxSentences) violations.push("too-many-sentences");
  if (maxWordsPerSentence > rules.maxWordsPerSentence) violations.push("sentence-too-long");
  if (questions > rules.maxQuestions) violations.push("multiple-questions");
  if (hasNonLatinScript(text) || looksSpanish(text)) violations.push("not-english");
  if (idioms.length > 0) violations.push("idiom-or-phrasal");
  if (hasIdentityLeak(text)) violations.push("identity-leak");
  if (CORRECTION_PATTERNS.some((p) => p.test(text))) violations.push("corrects-learner");
  return { ok: violations.length === 0, violations, metrics };
}
