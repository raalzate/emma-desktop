/**
 * Caso de uso: un turno de chat de simulación.
 *
 * El puerto `LlmGenerate` sólo acepta un `prompt` único (no un array de
 * mensajes), así que el historial se pliega dentro del prompt como
 * transcripción: system + historial + mensaje del aprendiz.
 *
 * Degradación con tope de 60s: si el LLM se pasa del presupuesto, devolvemos
 * los tokens parciales ya emitidos o, si no hay ninguno, un mensaje amable.
 */

import { LLM_TIMEOUT_SECONDS } from "@/config/session-config";
import type { LlmGenerate } from "@/domain/ai/llm-port";
import { capHistory, type ChatTurn } from "@/domain/chat/simulation-session";
import { layerHistory } from "@/domain/chat/history-layers";
import { buildSceneMemory, renderSceneMemory } from "@/domain/chat/scene-memory";
import { neutralContinuation } from "@/domain/chat/scene-recovery";
import { sanitizeReply, hasNonLatinScript } from "@/domain/chat/sanitize-reply";
import { hasIdentityLeak, removeIdentityLeak } from "@/domain/chat/identity-guard";
import { isGreeting, stripRepeatedGreeting } from "@/domain/chat/greeting-guard";
import { stripRepeatedOpener, stripRepeatedQuestions } from "@/domain/chat/repetition-guard";
import { isSubstantive } from "@/domain/chat/scene-state";
import { polishChatReply } from "@/domain/chat/chat-brevity";
import { CHAT_MAX_TOKENS } from "@/domain/shared/token-budgets";

/** Mensaje de degradación cuando el modelo se cuelga: en personaje, no técnico. */
export const CHAT_FALLBACK = "EMMA is having trouble responding right now. Please try again.";
const FALLBACK = CHAT_FALLBACK;

/** Tope de brevedad: EMMA responde en simulación con máximo 3 oraciones. */
const CHAT_REPLY_MAX_SENTENCES = 3;

const TIMEOUT = Symbol("timeout");

/**
 * Corre `run` con un presupuesto de reloj; resuelve al centinela TIMEOUT si se
 * pasa y CANCELA la generación: el motor local procesa una a la vez y una
 * generación vencida que sigue corriendo deja al reintento esperando detrás.
 */
function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  ms: number,
): Promise<T | typeof TIMEOUT> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<typeof TIMEOUT>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(TIMEOUT);
    }, ms);
  });
  return Promise.race([run(controller.signal), budget]).finally(() => clearTimeout(timer));
}

/**
 * Reconstruye el contexto COMPLETO del turno en un solo prompt (BUG-001, fondo):
 * la memoria incremental del motor local (KV-cache) perdía los turnos previos y
 * la persona resaludaba/ignoraba lo dicho. La fuente de verdad es el historial
 * de la app; cada turno viaja con transcripción etiquetada, el mensaje nuevo y
 * la instrucción de continuidad (con el ancla de personaje en el punto de
 * generación, donde el modelo pequeño más la respeta).
 */
function buildPrompt(
  history: ChatTurn[],
  userMessage: string,
  characterAnchor?: string,
  sceneCue?: string,
): string {
  if (history.length === 0) return userMessage;
  // Memoria de escena ANTES de la transcripción: los detalles concretos se
  // fijan aunque los turnos que los introdujeron ya se hayan recortado.
  const memory = renderSceneMemory(buildSceneMemory(history));
  // Capas de contexto: recientes verbatim, smalltalk viejo colapsado a una nota.
  const layered = layerHistory(history);
  const transcript = layered.turns
    .map((t) => `${t.role === "user" ? "Learner" : "You"}: ${t.content}`)
    .join("\n");
  const note = layered.note ? `${layered.note}\n` : "";
  const anchor = characterAnchor ? `${characterAnchor} ` : "";
  const script = sceneCue ? `SCENE SCRIPT — ${sceneCue}\n` : "";
  return (
    (memory ? `${memory}\n\n` : "") +
    `CONVERSATION SO FAR (your lines are "You:"):\n${note}${transcript}\n\n` +
    `NEW MESSAGE from the learner:\n${userMessage}\n\n` +
    script +
    `${anchor}React to the new message and continue the scene naturally — ` +
    "never repeat a greeting or an opener you already used, and never re-ask " +
    "something already answered above. " +
    "Reply with ONE short line of spoken dialogue — nothing else."
  );
}

export interface RunChatTurnArgs {
  llm: LlmGenerate;
  system: string;
  history: ChatTurn[];
  userMessage: string;
  /** Continuidad conversacional: permite al proveedor local mantener memoria real. */
  sessionId?: string;
  /**
   * Ancla de personaje (BUG-001): se antepone a cada turno de sesión local para
   * que el modelo pequeño no diluya la persona cuando el system quedó lejos en
   * el KV-cache. La nube no la necesita: recibe el system completo por turno.
   */
  characterAnchor?: string;
  /** Directiva de escena para ESTE turno (ver domain/chat/scene-state). */
  sceneCue?: string;
  /** Verify del loop: false ⇒ la respuesta se rechaza y se reintenta. */
  validateReply?: (reply: string) => boolean;
  /**
   * Turno de REPARACIÓN: el aprendiz no siguió a la persona y la orden es decir
   * lo mismo con palabras más simples. Los guardias anti-repetición no pueden
   * vetar eso — vetaban las dos generaciones y el turno caía en la recuperación
   * amnésica, que es exactamente «perder el hilo».
   */
  allowRestate?: boolean;
  /**
   * Ajuste final de redacción sobre la respuesta ya limpia (p.ej. la forma
   * llana para los niveles iniciales, #402). Corre antes del validador.
   */
  rewriteReply?: (reply: string) => string;
  /**
   * Reintento de ESTILO (#405): devuelve la indicación para pedir otra versión
   * cuando la respuesta es válida pero no cabe en el nivel, o `null` si cabe.
   * A diferencia de `validateReply`, si la segunda tampoco cabe se conserva la
   * primera: una respuesta difícil vale más que una frase de recuperación.
   */
  styleRetry?: (reply: string) => string | null;
  /** Nivel CEFR del aprendiz: elige el registro de la frase de recuperación. */
  learnerLevel?: string;
  /** Diagnóstico (#406): avisa qué rechazó cada generación que no llegó al aprendiz. */
  onRejected?: (event: ReplyRejection) => void;
  onToken?: (chunk: string) => void;
}

export type RejectionReason =
  | "empty"
  | "repeated-opener"
  | "repeated-question"
  | "repeats-last-turn"
  | "validator";

export interface ReplyRejection {
  /** 1 = primera generación, 2 = reintento. */
  attempt: 1 | 2;
  reason: RejectionReason;
  /** La respuesta tal como quedó tras la limpieza ("" si no sobrevivió nada). */
  reply: string;
}

interface Cleaned {
  text: string;
  /** Motivo cuando `text` es "". */
  reason?: RejectionReason;
  /** Lo que se rechazó, para el diagnóstico. */
  rejected?: string;
}

/**
 * Limpia artefactos, fugas, resaludos y openers repetidos. Devuelve "" cuando
 * nada válido sobrevivió O cuando la respuesta repite el último turno de la
 * persona: el caller decide reintentar o recuperar en personaje.
 */
function cleanReply(
  raw: string,
  maxSentences: number,
  alreadyGreeted: boolean,
  previousAssistantTurns: readonly string[],
  learnerGreeted: boolean,
  allowRestate = false,
  learnerSubstantive = false,
): Cleaned {
  const sane = sanitizeReply(raw);
  const noLeak = removeIdentityLeak(sane);
  const greetingSafe = stripRepeatedGreeting(noLeak, alreadyGreeted, { learnerGreeted });
  // En reparación se conserva el opener y se admite repetir: reformular lo
  // propio ES la orden del turno.
  const inCharacter = allowRestate
    ? greetingSafe
    : stripRepeatedOpener(greetingSafe, previousAssistantTurns);
  const polished = polishChatReply(inCharacter, maxSentences);
  if (allowRestate) return polished ? { text: polished } : { text: "", reason: "empty", rejected: "" };
  // T13 de #323: si el aprendiz CONTESTÓ, repetir una pregunta propia reciente
  // se lee como no escuchar: se quita esa pregunta y queda la reacción. Si no
  // contestó («Hi.»), volver a preguntar es lo correcto.
  const answered = learnerSubstantive ? stripRepeatedQuestions(polished, previousAssistantTurns) : polished;
  if (!answered) {
    // Se nombra el guardia que dejó la respuesta en nada: sin esto todo era «vacía».
    if (polished) return { text: "", reason: "repeated-question", rejected: polished };
    if (greetingSafe.trim()) return { text: "", reason: "repeated-opener", rejected: greetingSafe.trim() };
    return { text: "", reason: "empty", rejected: "" };
  }
  const last = previousAssistantTurns[previousAssistantTurns.length - 1]?.trim();
  return answered === last ? { text: "", reason: "repeats-last-turn", rejected: answered } : { text: answered };
}

/** Nudge correctivo del reintento: la primera generación fue inválida. */
const RETRY_NUDGE =
  "\n\nYour previous reply was rejected (meta text, repetition, or wrong language). " +
  "Reply again: ONE short, natural spoken line as your character, with different wording.";

/**
 * Compuerta de streaming (BUG-001): la UI mostraba los tokens crudos ANTES del
 * saneado — fugas de identidad y escrituras no latinas se veían en vivo aunque
 * la respuesta final saliera limpia. Se retiene la apertura hasta la primera
 * frontera de oración (o un tope de caracteres); si es segura fluye, si no se
 * suprime el stream y la burbuja recibe solo la respuesta final ya limpia.
 */
const STREAM_HOLDBACK_CHARS = 80;

function isStreamSafe(text: string): boolean {
  return !hasIdentityLeak(text) && !hasNonLatinScript(text);
}

const RESCUE_MIN_WORDS = 3;

/**
 * Rescate (#406): de una respuesta vetada se conserva lo que AFIRMA y se
 * descarta lo que pregunta. En el banco el veto caía sobre la pregunta
 * («…Are you staying for the afternoon sessions?») y con ella se perdía una
 * respuesta correcta («My talk is tomorrow morning.»), reemplazada por la frase
 * de recuperación. Se prefiere la generación más reciente; una coletilla
 * («I see.») no cuenta como respuesta.
 */
function rescueStatements(
  vetoed: readonly string[],
  validate: ((reply: string) => boolean) | undefined,
): string | null {
  for (const reply of [...vetoed].reverse()) {
    const sentences = reply.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? [];
    const statements = sentences.filter((s) => !s.trim().endsWith("?")).join("").trim();
    if (statements.split(/\s+/).filter(Boolean).length < RESCUE_MIN_WORDS) continue;
    if (!validate || validate(statements)) return statements;
  }
  return null;
}

/**
 * Pide UNA segunda versión cuando `styleRetry` lo indica. Sin streaming: la
 * burbuja ya mostró la primera y sólo cambia si la segunda es mejor.
 */
async function retryForStyle(
  args: RunChatTurnArgs,
  prompt: string,
  first: string,
  clean: (raw: string) => string,
): Promise<string | null> {
  const nudge = args.styleRetry?.(first) ?? null;
  if (!nudge) return null;
  const retry = await withTimeout(
    (signal) =>
      args.llm({
        prompt: prompt + nudge,
        system: args.system,
        maxTokens: CHAT_MAX_TOKENS,
        sessionId: args.sessionId,
        signal,
        tag: "chat-style-retry",
      }),
    LLM_TIMEOUT_SECONDS * 1000,
  );
  const second = retry === TIMEOUT ? "" : clean(retry);
  return second && args.styleRetry?.(second) === null ? second : null;
}

/** Ejecuta un turno: arma el prompt, hace streaming y devuelve la respuesta completa. */
export async function runChatTurn(args: RunChatTurnArgs): Promise<string> {
  const prompt = buildPrompt(
    capHistory(args.history),
    args.userMessage,
    args.characterAnchor,
    args.sceneCue,
  );
  // La persona ya abrió la escena si hay algún turno suyo en el historial.
  const alreadyGreeted = args.history.some((t) => t.role === "assistant");
  const previousAssistant = args.history
    .filter((t) => t.role === "assistant")
    .map((t) => t.content);
  const tokens: string[] = [];
  let held = "";
  let flushing = false;
  let suppressed = false;
  const onToken = (chunk: string): void => {
    tokens.push(chunk);
    if (!args.onToken || suppressed) return;
    if (flushing) {
      args.onToken(chunk);
      return;
    }
    held += chunk;
    const atBoundary = /[.!?…]\s/.test(held) || held.length >= STREAM_HOLDBACK_CHARS;
    if (!atBoundary) return;
    if (isStreamSafe(held)) {
      flushing = true;
      args.onToken(held);
    } else {
      suppressed = true;
    }
  };
  // Limpieza + Verify del loop: una respuesta que el validador rechaza
  // (p.ej. re-pregunta un ítem del checklist ya cubierto) cuenta como inválida.
  // El aprendiz saludó en este turno: la persona puede devolver el saludo. Sin
  // esto, responder "hi, good morning" con una pregunta seca era lo normal.
  const learnerGreeted = isGreeting(args.userMessage);
  const learnerSubstantive = isSubstantive(args.userMessage);
  // Respuestas limpias que el validador vetó: materia prima del rescate.
  const vetoed: string[] = [];
  const clean = (raw: string, attempt: 1 | 2 = 1): string => {
    const result = cleanReply(
      raw,
      CHAT_REPLY_MAX_SENTENCES,
      alreadyGreeted,
      previousAssistant,
      learnerGreeted,
      args.allowRestate ?? false,
      learnerSubstantive,
    );
    if (!result.text) {
      args.onRejected?.({ attempt, reason: result.reason ?? "empty", reply: result.rejected ?? "" });
      return "";
    }
    const cleaned = args.rewriteReply ? args.rewriteReply(result.text) : result.text;
    if (args.validateReply && !args.validateReply(cleaned)) {
      args.onRejected?.({ attempt, reason: "validator", reply: cleaned });
      vetoed.push(cleaned);
      return "";
    }
    return cleaned;
  };
  const result = await withTimeout(
    (signal) =>
      args.llm({
        prompt,
        system: args.system,
        maxTokens: CHAT_MAX_TOKENS,
        sessionId: args.sessionId,
        onToken,
        signal,
        tag: "chat",
      }),
    LLM_TIMEOUT_SECONDS * 1000,
  );
  // Timeout: devuelve lo parcial ya emitido, o el fallback si no hubo tokens.
  if (result === TIMEOUT) {
    if (tokens.length === 0) return FALLBACK;
    return clean(tokens.join("")) || FALLBACK;
  }
  const first = clean(result);
  if (first) return (await retryForStyle(args, prompt, first, clean)) ?? first;
  if (!result.trim()) return FALLBACK;
  // Loop de validación (BUG-001): la generación fue basura (meta/fuga/repetición)
  // → UN reintento con nudge correctivo, sin streaming (la burbuja espera el final).
  const retry = await withTimeout(
    (signal) =>
      args.llm({
        prompt: prompt + RETRY_NUDGE,
        system: args.system,
        maxTokens: CHAT_MAX_TOKENS,
        sessionId: args.sessionId,
        signal,
        tag: "chat-retry",
      }),
    LLM_TIMEOUT_SECONDS * 1000,
  );
  const second = retry === TIMEOUT ? "" : clean(retry, 2);
  if (second) return second;
  const rescued = rescueStatements(vetoed, args.validateReply);
  if (rescued) return rescued;
  // Dos generaciones inválidas → continuación neutral (T7 de #323): ni tercer
  // intento con contexto recortado ni «retomar la pregunta abierta», que
  // re-preguntaba lo que el aprendiz acababa de contestar.
  return neutralContinuation(previousAssistant[previousAssistant.length - 1] ?? "", args.learnerLevel);
}
