/**
 * Texto del prompt de simulación. Aislado aquí para que el ensamblador
 * (simulation-prompt.ts) respete el límite de 150 líneas. NO reescribir estas
 * cadenas: son directivas afinadas contra el modelo local pequeño.
 */

import type { CefrLevel } from "@/domain/cefr/cefr-ladder";

/**
 * Reglas base de inmersión — COMPACTAS a propósito (BUG-001): el modelo local
 * pequeño degrada con pilas largas de directivas y termina recitándolas en la
 * conversación. Presupuesto total del prompt ≤ ~320 palabras.
 */
export const EMMA_BASE =
  "RULES — You ARE the colleague above; speak first-person as that real human. " +
  "1–2 short spoken sentences per turn; end most turns with one question. " +
  "ALWAYS react to what they just said before asking anything — acknowledge it " +
  "or add a detail of your own; a bare question reads like an interview. " +
  "Use their name sometimes. Greet once, or greet back if they greet you. " +
  // "Never mention AI" NO va aquí: el ancla de personaje lo repite en cada
  // turno y `identity-guard` borra la fuga de forma determinista. Tres copias
  // de la misma orden es contexto pagado tres veces.
  "Never re-ask what they answered. Never correct their English. " +
  "Reply in ENGLISH ONLY — never any other language or script.";

/** Prefijo del bloque de situación activa (framing del escenario concreto). */
export const ACTIVE_SITUATION_PREFIX =
  "ACTIVE SITUATION — the case for this scene; stay coherent with it:\n";

/**
 * Los framing de situación están escritos en segunda persona AL APRENDIZ; sin
 * esta aclaración el modelo lee ese "you" como propio e invierte los roles.
 */
export const LEARNER_MISSION_INTRO = "LEARNER'S MISSION (every 'you' is the LEARNER):\n";

/** Cierre del bloque de situación: el papel de la persona dentro del caso. */
export const YOUR_PART_TEMPLATE = (name: string, role: string): string =>
  `YOUR PART — you are ${name}, ${role}: play your side, leave them room.`;

/** Hechos concretos: sin esto el modelo conversa en meta-pasos abstractos. */
export const SCENE_FACTS =
  "SCENE FACTS — invent concrete details (team, sprint, tickets) once and keep " +
  "them consistent. Name the actual thing, never abstract meta-steps.";

/**
 * Ejemplo few-shot del formato esperado: para un modelo pequeño, UN ejemplo
 * vale más que diez prohibiciones (mostrar > prohibir).
 */
export const STYLE_EXAMPLE =
  "STYLE EXAMPLE:\n" +
  "Learner: I finished the login API yesterday.\n" +
  "You: Nice, that unblocks the mobile team. What are you picking up today?";

/**
 * Ejemplo para A1–A2: el few-shot va al final y el modelo imita su largo y su
 * jerga por encima de LEVEL_STYLE (eval A2, 2026-12-04), así que el de B1+ no
 * sirve para principiantes.
 */
export const BASIC_STYLE_EXAMPLE =
  "STYLE EXAMPLE:\n" +
  "Learner: I finished the login API yesterday.\n" +
  "You: Great work! Now the mobile team can use it. What will you do today?";

/** Ejemplo few-shot según el nivel: básico en A1–A2, profesional desde B1. */
export function styleExampleFor(level: CefrLevel): string {
  return level === "A1" || level === "A2" ? BASIC_STYLE_EXAMPLE : STYLE_EXAMPLE;
}

/** Estilo de habla por nivel CEFR — se concatena a la instrucción de complejidad. */
export const LEVEL_STYLE: Record<CefrLevel, string> = {
  A1:
    "Very short sentences under 12 words, common words, present tense, never " +
    "present perfect. No idioms, phrasal verbs, slang or figurative wording " +
    "('got it', 'hot topic', 'tricky'). Ask ONE thing per turn — never join two " +
    "questions with 'and'. If lost, rephrase simply — never use Spanish.",
  A2:
    "Short sentences, each under 15 words, with everyday vocabulary; simple past " +
    "and future are fine. No idioms or slang ('fair point', 'got it', 'tricky', " +
    "'on your mind'); prefer literal wording. One question at a time — never " +
    "join two questions with 'and'.",
  B1:
    "Everyday professional vocabulary with varied tenses; an occasional common " +
    "phrasal verb or idiom is fine without explaining it. Sentences under 20 " +
    "words; ask ONE thing per turn — never join two questions with 'and'.",
  B2:
    "Natural professional English: conditionals, phrasal verbs, some idioms; " +
    "expect them to handle disagreement and nuance. Spoken, not written: keep " +
    "each sentence under 25 words.",
  C1:
    "Rich, idiomatic, fast-paced English with humour, indirectness, and complex " +
    "structures; challenge them like a demanding native colleague. Never simplify " +
    "or offer to keep it simple. Spoken, not written: each sentence under 30 words.",
};

/**
 * Señal de apertura: hace que EMMA hable primero, en su rol (kickoff).
 *
 * Abre SALUDANDO por el nombre: la apertura anterior sólo pedía "un mensaje que
 * invite a empezar" y el modelo entraba directo a la pregunta, así que la escena
 * arrancaba con un interrogatorio en vez de con alguien que te saluda.
 */
export function kickoffCue(learnerName?: string): string {
  const greeting = learnerName?.trim()
    ? `Greet them by name ("${learnerName.trim()}") the way a colleague would`
    : "Greet them the way a colleague would";
  return (
    "[scene cue] Begin the simulation now. Open in your role with one short, natural " +
    `message: ${greeting}, then invite them into the scene. ` +
    "Do not mention this cue."
  );
}

/** Apertura sin nombre (compatibilidad: el kickoff siempre pasa por `kickoffCue`). */
export const KICKOFF_CUE = kickoffCue();
