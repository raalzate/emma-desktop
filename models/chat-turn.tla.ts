/**
 * Modelo TLA-ts del turno de chat de simulación y del cierre de la escena.
 *
 * Caller real: `send` en src/components/chat/use-chat-session.ts, que llama a
 * `runtime.chatTurn` → `runChatTurn` (run-chat-turn-use-case.ts). El cierre lo
 * deciden `resolveSceneClose` (tras cada respuesta) y el botón «Finish» de
 * chat-pane.tsx (useEndSession → useFinishSession.finish).
 *
 * Cada tramo entre `await` es una acción, así el verificador intercala lo que
 * corre en segundo plano: el juez tardío, la gramática diferida (cola FIFO del
 * motor) y la generación de la lección. Lo que pasa DENTRO de runChatTurn
 * (primera generación, reintento de validación, reintento de estilo, rescate,
 * timeout) se resume en `chatTurnOutcome`, espejo de sus ramas.
 *
 * Supuesto: React vacía el estado de un evento discreto antes del siguiente,
 * así que `send` ve `busy` al día (no se modela un cierre obsoleto del callback).
 * Escena acotada: 2 objetivos, 3 turnos de presupuesto, 2 para calificar.
 */
import { endsWithQuestion, MAX_GRACE_TURNS, resolveSceneClose } from "../src/domain/chat/scene-closing";
import { neutralContinuation } from "../src/domain/chat/scene-recovery";
import { recastForTurn } from "../src/domain/chat/recast";
import { acceptsReply, canSendTurn } from "../src/domain/chat/turn-gate";

const CHECKLIST_ITEMS = 2;
const MAX_TURNS = 3;
const MIN_TURNS = 2;

/** Cómo sale la primera generación de runChatTurn. */
type First =
  | "fits" // válida y cabe en el nivel
  | "hard" // válida pero styleRetry pide otra versión
  | "invalid" // la limpieza o el veto la dejan vacía
  | "blank" // el modelo no devolvió nada
  | "timeout-empty" // venció el tope sin tokens
  | "timeout-partial-ok" // venció con tokens que sobreviven la limpieza
  | "timeout-partial-bad"; // venció con tokens que no la sobreviven

/** Cómo sale la segunda generación, si la hay. */
type Second = "ok" | "bad" | "timeout";

type Kind = "first" | "styled" | "second" | "rescued" | "neutral" | "fallback" | "partial";

interface Outcome {
  calls: number;
  styleRetry: boolean;
  validationRetry: boolean;
  kind: Kind;
}

/** Espejo de las ramas de runChatTurn + retryForStyle. */
const chatTurnOutcome = (first: First, second: Second, rescue: boolean): Outcome => {
  const one = (kind: Kind): Outcome => ({ calls: 1, styleRetry: false, validationRetry: false, kind });
  if (first === "timeout-empty" || first === "timeout-partial-bad" || first === "blank") return one("fallback");
  if (first === "timeout-partial-ok") return one("partial");
  if (first === "fits") return one("first");
  if (first === "hard") {
    return { calls: 2, styleRetry: true, validationRetry: false, kind: second === "ok" ? "styled" : "first" };
  }
  const kind: Kind = second === "ok" ? "second" : rescue ? "rescued" : "neutral";
  return { calls: 2, styleRetry: false, validationRetry: true, kind };
};

const LAST_EMMA_LINE = "Where do you work?";

/** Una corrección cualquiera: al modelo sólo le importa de qué turno es. */
const SLIP = { label: "grammar" as const, original: "i go", corrected: "I went" };

/** El texto final importa sólo para saber si deja una pregunta abierta. */
const replyText = (kind: Kind, asks: boolean): string => {
  if (kind === "fallback") return "EMMA is having trouble responding right now. Please try again.";
  if (kind === "neutral") return neutralContinuation(LAST_EMMA_LINE, "A2");
  if (kind === "rescued") return "My talk is tomorrow morning.";
  return asks ? "Nice. And what do you do there?" : "Nice, that sounds great.";
};

// ── Estado de la sesión ────────────────────────────────────────────────────
let turn = 0;
let busy = false;
let stage: "idle" | "awaiting-judge" | "generating" = "idle";
let covered = 0;
let graceUsed = 0;
let sceneComplete = false;
let judgePending = false;
/** Turnos cuya gramática diferida sigue en la cola del motor (FIFO). */
let grammarQueue: number[] = [];
/** Turno al que pertenece la corrección lista para el próximo recast (0 = ninguna). */
let pendingRecastFrom = 0;
/** Turnos cuya gramática ya cargó sus errores a la sesión. */
let grammarDone = 0;
/** Algún turno consumió un recast que no era del turno anterior. */
let staleRecast = false;
let replies = 0;
let replyAfterClose = false;
/**
 * Lección: `finish` marca el cierre (`beginClosing`), espera el libro de
 * errores (`errorsSettled`) y recién ahí los lee. `lesson` es null hasta leerlos.
 */
let finishing: "no" | "running" | "done" = "no";
let lessonTurns = 0;
let lesson: { turns: number; grammarDone: number } | null = null;

const startFinish = () => {
  finishing = "running";
  lessonTurns = turn;
};

/**
 * El aprendiz envía (composer). Guardia real: `canSendTurn` con el cierre en curso.
 * @fair — supuesto: el aprendiz sigue hablando mientras la escena esté abierta.
 */
export const send = () => {
  if (!canSendTurn({ text: "hi", busy, sceneComplete, closing: finishing !== "no" })) return;
  turn = turn + 1;
  busy = true;
  stage = "awaiting-judge";
};

/**
 * El juez tardío del turno anterior termina (puede cubrir un objetivo).
 * @fair — el juez tiene tope de reloj.
 */
export const lateJudgeSettles = (coversItem: boolean) => {
  if (!judgePending) return;
  judgePending = false;
  if (coversItem && covered < CHECKLIST_ITEMS) covered = covered + 1;
};

/**
 * El motor termina la gramática más vieja de la cola: deja el recast listo.
 * @fair
 */
export const grammarSettles = () => {
  if (grammarQueue.length === 0) return;
  const [head, ...rest] = grammarQueue;
  grammarQueue = rest;
  pendingRecastFrom = head;
  grammarDone = grammarDone + 1;
};

/**
 * Tras `await lateJudge.current`: observación rápida, recast y directiva.
 * @fair
 */
export const observeAndAsk = (coversItem: boolean) => {
  if (stage !== "awaiting-judge" || judgePending) return;
  const pending = pendingRecastFrom === 0 ? null : { turn: pendingRecastFrom, errors: [SLIP] };
  const used = recastForTurn(pending, turn);
  if (used.length > 0 && pendingRecastFrom !== turn - 1) staleRecast = true;
  pendingRecastFrom = 0;
  if (coversItem && covered < CHECKLIST_ITEMS) covered = covered + 1;
  stage = "generating";
};

/**
 * `await runtime.chatTurn(...)` resuelve: se agrega la respuesta y se decide el cierre.
 * Para el estado sólo importa el tipo de respuesta (`kind`, salida de
 * chatTurnOutcome) y si deja una pregunta abierta.
 * @fair — withTimeout garantiza que la generación termina.
 */
export const replyArrives = (kind: Kind, asks: boolean, fastPath: boolean) => {
  if (stage !== "generating") return;
  const keep = acceptsReply({ sceneComplete, closing: finishing !== "no" });
  busy = false;
  stage = "idle";
  if (!keep) return;
  if (sceneComplete) replyAfterClose = true;
  replies = replies + 1;
  if (!fastPath) judgePending = true;
  grammarQueue = [...grammarQueue, turn];
  const decision = resolveSceneClose({
    checklistComplete: covered === CHECKLIST_ITEMS,
    turn,
    maxTurns: MAX_TURNS,
    lastReply: replyText(kind, asks),
    graceTurnsUsed: graceUsed,
    minTurns: MIN_TURNS,
  });
  if (decision.grantGrace) graceUsed = graceUsed + 1;
  if (decision.close && !sceneComplete) {
    sceneComplete = true;
    // autoFinish: el efecto arranca `finish` con el render en que cerró la escena.
    if (finishing === "no") startFinish();
  }
};

/** Botón «Finish» del header: deshabilitado con `busy`, sin turnos o ya corriendo. */
export const finishEarly = () => {
  if (sceneComplete || busy || turn === 0 || finishing !== "no") return;
  startFinish();
};

/**
 * La lección queda lista: `saveLesson` cierra la escena.
 * @fair
 */
export const lessonReady = () => {
  if (finishing !== "running") return;
  // errorsSettled: espera la gramática en cola antes de leer los errores.
  if (grammarQueue.length > 0) return;
  lesson = { turns: lessonTurns, grammarDone };
  finishing = "done";
  sceneComplete = true;
};

// ── Propiedades ────────────────────────────────────────────────────────────

const FIRSTS: First[] = ["fits", "hard", "invalid", "blank", "timeout-empty", "timeout-partial-ok", "timeout-partial-bad"];
const SECONDS: Second[] = ["ok", "bad", "timeout"];

/** Toda combinación de generaciones: como mucho dos, y un solo tipo de reintento. */
export const atMostTwoGenerations = () =>
  FIRSTS.every((f) =>
    SECONDS.every((s) =>
      [true, false].every((rescue) => {
        const o = chatTurnOutcome(f, s, rescue);
        return o.calls <= 2 && !(o.styleRetry && o.validationRetry);
      }),
    ),
  );

/** Nunca hay dos turnos en vuelo: `stage` sólo avanza con `busy`. */
export const singleTurnInFlight = () => (stage === "idle") === !busy;

/** El presupuesto más la gracia acota la escena. */
export const turnsBounded = () => turn <= MAX_TURNS + MAX_GRACE_TURNS;

/** La persona no responde en una escena ya cerrada. */
export const noReplyAfterClose = () => !replyAfterClose;

/** La lección cuenta todos los turnos que tuvo la escena. */
export const lessonCoversEveryTurn = () => lesson === null || lesson.turns === turn;

/** La lección cuenta los errores de gramática de todos sus turnos. */
export const lessonCountsAllErrors = () => lesson === null || lesson.grammarDone === lesson.turns;

/** El recast diferido corrige «their previous line»: la del turno anterior. */
export const recastIsFromPreviousTurn = () => !staleRecast;

/** Respuestas: nunca más que turnos. */
export const oneReplyPerTurn = () => replies <= turn;

/**
 * Con el aprendiz hablando, la escena termina.
 * @eventually
 */
export const sceneEnds = () => sceneComplete;

/** Rasgo de la limpieza: la frase de recuperación no deja preguntas sin querer. */
export const fallbackNeverAsks = () =>
  !endsWithQuestion(replyText("fallback", true)) && !endsWithQuestion(replyText("rescued", true));
