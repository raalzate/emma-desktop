/**
 * Modelo TLA-ts de la sesión de ejercicio cerrado (drill de Practice).
 *
 * Usa el reducer real del dominio (drill-session.ts) y el diagnóstico real de
 * respuestas; el modelo solo pone el estado y las acciones que la UI dispara
 * (exercise-drill.tsx): responder, reintentar tras un "casi", pedir pista,
 * pasar al siguiente y repetir los fallados. La UI solo ofrece repetir si hubo
 * fallos, pero el modelo NO copia esa guarda: el dominio tiene que ser seguro
 * por sí mismo en cualquier ronda (sin fallos, repetir no hace nada).
 *
 * Fuera del modelo: XP, guardar en Repaso (SRS), «Explain with Emma», opciones
 * de elección múltiple y ejercicios de varios huecos. El ejercicio es fijo, con
 * dos ítems de un hueco; las respuestas posibles cubren correcto, tipeo
 * ("casi"), error y vacío para cada ítem.
 */
import {
  nextItem,
  restartWithFailed,
  retryItem,
  revealHint,
  startDrill,
  submitDraft,
  summarizeDrill,
  type DrillState,
} from "../src/domain/exercises/drill-session";
import type { UnitExercise } from "../src/domain/exercises/exercise";

const SOURCE: UnitExercise = {
  id: "1A",
  unit: 1,
  kind: "fill",
  promptEs: "Completa",
  items: [
    { stem: "I __ home", answer: "go" },
    { stem: "She __ out", answer: "went" },
  ],
};

/** Tope de rondas de "repetir los fallados": acota la búsqueda, no es regla de la app. */
const MAX_ROUNDS = 3;

let drill: DrillState = startDrill(SOURCE);

/**
 * El aprendiz envía una respuesta (texto libre).
 * @fair — supuesto: mientras hay un ítem abierto, el aprendiz termina respondiendo.
 */
export const submit = (draft: "go" | "gi" | "went" | "wint" | "zz" | "") => {
  drill = submitDraft(drill, draft);
};

/**
 * Tras un "casi", vuelve a intentar.
 * @fair
 */
export const retry = () => {
  drill = retryItem(drill);
};

export const hint = () => {
  drill = revealHint(drill);
};

/**
 * Pasa al ítem siguiente tras la revisión.
 * @fair
 */
export const next = () => {
  drill = nextItem(drill);
};

/** «Repeat the missed ones» desde el resumen, con o sin fallos (sin la guarda de la UI). */
export const repeatMissed = () => {
  if (drill.phase !== "finished") return;
  if (drill.round >= MAX_ROUNDS) return;
  drill = restartWithFailed(drill);
};

const roundTotal = () => drill.exercise.items.length;
const closedPhase = () => drill.phase === "reviewing" || drill.phase === "finished";

/** Cada ítem se cuenta una sola vez y en orden: resultados = ítems cerrados. */
export const eachItemCountedOnce = () =>
  drill.results.length === drill.index + (closedPhase() ? 1 : 0) &&
  drill.results.every((r, i) => r.index === i);

/** Nunca más de dos intentos por ítem; el reintento solo existe tras el primero. */
export const attemptsWithinCap = () =>
  drill.attempts <= 2 &&
  drill.results.every((r) => r.attempts >= 1 && r.attempts <= 2) &&
  (drill.phase !== "retrying" || drill.attempts === 1);

/** Un "casi" en el primer intento nunca cierra el ítem: siempre hay segunda oportunidad. */
export const nearGetsSecondChance = () => {
  if (drill.phase !== "reviewing") return true;
  const last = drill.results[drill.results.length - 1];
  return !(last.verdict === "wrong" && last.attempts === 1 && drill.lastDiagnosis?.verdict === "near");
};

/** La clave solo se muestra en revisión, y para entonces ya hubo un intento. */
export const keyOnlyAfterTrying = () => drill.phase !== "reviewing" || drill.attempts >= 1;

/** Pistas y rachas dentro de sus límites. */
export const boundsHold = () =>
  drill.hintLevel >= 0 &&
  drill.hintLevel <= 2 &&
  drill.streak <= drill.bestStreak &&
  drill.bestStreak <= drill.results.length;

/** El resumen es coherente: todos los ítems cerrados, % en 0..100, correctos ≤ total. */
export const summaryConsistent = () => {
  if (drill.phase !== "finished") return true;
  const s = summarizeDrill(drill);
  return (
    drill.results.length === roundTotal() &&
    s.total === roundTotal() &&
    s.correct + s.failedIndexes.length === s.total &&
    s.masteryPct >= 0 &&
    s.masteryPct <= 100
  );
};

/**
 * Los fallos se informan en índices del ejercicio FUENTE (los usa Repaso):
 * cada uno apunta al mismo ítem que se falló en la ronda, sin repetidos.
 */
export const failuresMapToSource = () => {
  if (drill.phase !== "finished") return true;
  const failed = summarizeDrill(drill).failedIndexes;
  const roundFailed = drill.results.filter((r) => r.verdict === "wrong").map((r) => r.index);
  return (
    new Set(failed).size === failed.length &&
    failed.every((src, k) => SOURCE.items[src]?.stem === drill.exercise.items[roundFailed[k]].stem)
  );
};

/** En cualquier ronda, cada ítem apunta a su ítem del ejercicio fuente. */
export const roundMapsToSource = () =>
  drill.sourceIndexes.length === drill.exercise.items.length &&
  drill.exercise.items.every((it, i) => SOURCE.items[drill.sourceIndexes[i]]?.stem === it.stem);

/**
 * Una ronda de repetición contiene exactamente los ítems fallados de la anterior.
 * @always
 */
export const repeatHasOnlyMissed = (before: { drill: DrillState }) => {
  if (drill.round === before.drill.round) return true;
  const missed = before.drill.results.filter((r) => r.verdict === "wrong").map((r) => before.drill.exercise.items[r.index].stem);
  const now = drill.exercise.items.map((it) => it.stem);
  return now.length === missed.length && now.every((s, i) => s === missed[i]);
};

/**
 * Con el aprendiz respondiendo y avanzando, la sesión llega al resumen.
 * @eventually
 */
export const reachesSummary = () => drill.phase === "finished";
