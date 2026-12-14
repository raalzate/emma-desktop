/**
 * Verificador por nivel al servicio del turno (#405).
 *
 * El "why": los verificadores de `src/domain/cefr/` sólo medían (pruebas y
 * baterías); una respuesta que no cabía en el nivel llegaba igual al aprendiz.
 * Este módulo los convierte en una decisión: ¿vale la pena pedirle al modelo
 * UNA segunda versión, y con qué indicación?
 *
 * Sólo reintenta por estilo (largo, preguntas, redacción por encima del
 * nivel). Idioma, identidad y corrección ya tienen sus propios guardias en el
 * turno; duplicarlos aquí sólo sumaría llamadas. Dominio puro.
 */

import { checkA1Reply } from "@/domain/cefr/a1-reply-check";
import { checkA2Reply } from "@/domain/cefr/a2-reply-check";
import { checkB1Reply } from "@/domain/cefr/b1-reply-check";
import { checkB2Reply } from "@/domain/cefr/b2-reply-check";
import { checkC1Reply } from "@/domain/cefr/c1-reply-check";
import type { ReplyStyleCheck, ReplyStyleViolation } from "@/domain/cefr/reply-style-check";

const CHECK_BY_LEVEL: Readonly<Record<string, (reply: string) => ReplyStyleCheck>> = {
  A1: checkA1Reply,
  A2: checkA2Reply,
  B1: checkB1Reply,
  B2: checkB2Reply,
  C1: checkC1Reply,
};

/** Verificador del nivel, o `null` si el nivel no tiene uno. */
export function checkReplyForLevel(level: string, reply: string): ReplyStyleCheck | null {
  return CHECK_BY_LEVEL[level]?.(reply) ?? null;
}

function hintFor(violation: ReplyStyleViolation, check: ReplyStyleCheck): string | null {
  if (violation === "sentence-too-long") return "use shorter sentences";
  if (violation === "multiple-questions") return "ask only ONE question";
  if (violation === "idiom-or-phrasal") {
    const named = check.metrics.idioms.map((e) => `'${e}'`).join(", ");
    return `use plain, literal words (not ${named})`;
  }
  return null;
}

/**
 * Indicación para pedir otra versión, o `null` si la respuesta ya cabe en el
 * nivel (o si lo que falla no es de estilo).
 */
export function styleRetryNudge(level: string, reply: string): string | null {
  const check = checkReplyForLevel(level, reply);
  if (!check || check.ok) return null;
  const hints = check.violations.map((v) => hintFor(v, check)).filter((h): h is string => h !== null);
  if (hints.length === 0) return null;
  return (
    `\n\nYour previous reply was too hard for a ${level} learner. ` +
    `Say the same idea again as your character: ${hints.join("; ")}.`
  );
}
