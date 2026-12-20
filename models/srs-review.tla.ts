/**
 * Modelo TLA-ts del repaso espaciado (pestaña Review de Practice).
 *
 * Reproduce lo que hace `srs-review.tsx` con los casos de uso reales:
 * al abrir carga las tres colas (text/audio/mixed) con `startReviewSession`
 * (vencidas → filtro de modo → descarte de reformulaciones → orden por caja →
 * tope) y cuenta con `countDueByMode`. Al cambiar de modo la cola sale de
 * `poolForMode` (sin las ya respondidas). Cada respuesta aplica `answerCard`
 * (relee la tarjeta y aplica `reviewCard`) y promete la próxima fecha con
 * `daysUntilNextReview` sobre la tarjeta guardada.
 *
 * Escala: 3 tarjetas fijas, días 0..3 y tope de sesión 2 (el real es 15).
 * El tope reducido reproduce con 2 tarjetas lo que en la app pide 15 o más.
 * Fuera del modelo: el texto que escribe el aprendiz (checkRecall se reduce a
 * acierto/fallo), los logros, la lección «Review your cards» y el alta de
 * tarjetas nuevas.
 */
import { BOX_INTERVALS_DAYS, dueCards, isDue, reviewCard, type LeitnerBox } from "../src/domain/srs/leitner";
import { daysUntilNextReview, isTeachableCard } from "../src/domain/srs/recall-check";
import {
  countDueByMode,
  filterByMode,
  initialReviewMode,
  poolForMode,
  type ReviewMode,
} from "../src/domain/srs/review-mode";
import type { SrsCard } from "../src/domain/srs/srs-card";

type Id = "r" | "p" | "d";
type Box = 1 | 2 | 3 | 4 | 5;
type Mode = "text" | "audio" | "mixed";
type Snap = { id: Id; box: Box; last: number };

const IDS: Id[] = ["r", "p", "d"];
const SESSION_LIMIT = 2;
const MAX_DAY = 3;
const CLIP = "emma-clip";

/** Contenido fijo de cada tarjeta, tomado de los fixtures de las pruebas. */
const CONTENT: Record<Id, Pick<SrsCard, "kind" | "front" | "back">> = {
  // Reformulación del corrector: no enseña nada (recall-scaffold.test.ts).
  r: { kind: "sentence-production", front: 'Corrige esta frase: "I finished the issues"', back: "I finished the tasks." },
  p: { kind: "sentence-production", front: 'Corrige esta frase: "i am working about new features"', back: "I am working on new features" },
  d: { kind: "audio-recall", front: "Listen and type what you hear.", back: "the deploy failed at 3pm" },
};
const TEACHABLE: Record<Id, boolean> = {
  r: isTeachableCard(CONTENT.r),
  p: isTeachableCard(CONTENT.p),
  d: isTeachableCard(CONTENT.d),
};

// Repositorio: tarjetas recién creadas el día 0, en caja 1 (STARTING_BOX).
let box: Record<Id, Box> = { r: 1, p: 1, d: 1 };
let last: Record<Id, number> = { r: 0, p: 0, d: 0 };
let today = 0;
let clipOnDisk = true;

// Pantalla de repaso.
let open = false;
let mode: Mode = "text";
let openedOnEmptyMode = false;
let pools: Record<Mode, Snap[]> = { text: [], audio: [], mixed: [] };
let counts: Record<Mode, number> = { text: 0, audio: 0, mixed: 0 };
let queue: Snap[] = [];
// Foto que guarda la pantalla al abrir: el selector cuenta sobre ella.
let openSnapshot: Snap[] = [];
let openDay = 0;
let openClipsKnown = true;
let openClipOnDisk = true;
let displayed: Record<Mode, number> = { text: 0, audio: 0, mixed: 0 };
let answeredIds: Id[] = [];
let index = 0;
let lastAnswer: null | {
  id: Id;
  correct: boolean;
  wasDue: boolean;
  boxBefore: Box;
  boxAfter: Box;
  promisedDays: number;
} = null;

const card = (id: Id): SrsCard => ({
  id,
  ...CONTENT[id],
  box: box[id],
  lastReviewedDay: last[id],
  ...(id === "d" ? { audioId: CLIP } : {}),
});

const snap = (c: SrsCard): Snap => ({ id: c.id as Id, box: c.box as Box, last: c.lastReviewedDay });

/** Cuerpo síncrono de startReviewSession: el descarte va antes del tope. */
const loadPool = (m: ReviewMode, clips: ReadonlySet<string> | undefined): Snap[] => {
  const cards = IDS.map(card);
  const due = filterByMode(dueCards(cards, today) as SrsCard[], m, clips).filter((c) => TEACHABLE[c.id as Id]);
  const sorted = [...due].sort((a, b) => a.box - b.box);
  return sorted.slice(0, SESSION_LIMIT).map(snap);
};

/** Pasa un día. */
export const nextDay = () => {
  if (today >= MAX_DAY) return;
  today = today + 1;
  lastAnswer = null;
};

/** La retención de audio borra el clip de la tarjeta de dictado. */
export const deleteClip = () => {
  if (!clipOnDisk) return;
  clipOnDisk = false;
  lastAnswer = null;
};

/**
 * Abre la pantalla. `clipsKnown` = falso cuando `audio.has` falla y la
 * pantalla supone que todos los clips están.
 */
export const openReview = (clipsKnown: boolean) => {
  if (open) return;
  const clips = clipsKnown ? new Set(clipOnDisk ? [CLIP] : []) : undefined;
  pools = { text: loadPool("text", clips), audio: loadPool("audio", clips), mixed: loadPool("mixed", clips) };
  const c = countDueByMode(IDS.map(card), today, clips);
  counts = { text: c.text, audio: c.audio, mixed: c.mixed };
  mode = initialReviewMode(c);
  queue = pools[mode];
  answeredIds = [];
  openSnapshot = IDS.map((id) => snap(card(id)));
  openDay = today;
  openClipsKnown = clipsKnown;
  openClipOnDisk = clipOnDisk;
  refreshSelector();
  openedOnEmptyMode = c.mixed > 0 && c[mode] === 0;
  index = 0;
  open = true;
  lastAnswer = null;
};

/** El aprendiz cambia de modo en el selector: la cola vuelve a empezar. */
export const changeMode = (next: Mode) => {
  if (!open || next === mode) return;
  mode = next;
  queue = poolForMode(pools, next, new Set<string>(answeredIds));
  refreshSelector();
  index = 0;
  lastAnswer = null;
};

/** Responde la tarjeta actual (grade → answerCard). */
export const answer = (correct: boolean) => {
  if (!open || index >= queue.length) return;
  const shown = queue[index];
  const stored = card(shown.id);
  const wasDue = isDue(stored, today);
  const updated = reviewCard(stored, correct, today);
  const promisedDays = daysUntilNextReview(updated);
  answeredIds = answeredIds.includes(shown.id) ? answeredIds : [...answeredIds, shown.id];
  refreshSelector();
  box = { ...box, [shown.id]: updated.box as Box };
  last = { ...last, [shown.id]: updated.lastReviewedDay };
  lastAnswer = {
    id: shown.id,
    correct,
    wasDue,
    boxBefore: stored.box as Box,
    boxAfter: updated.box as Box,
    promisedDays,
  };
  index = index + 1;
};

/** Sale de la pantalla (terminada o a medias). */
export const leave = () => {
  if (!open) return;
  open = false;
  pools = { text: [], audio: [], mixed: [] };
  counts = { text: 0, audio: 0, mixed: 0 };
  queue = [];
  answeredIds = [];
  openSnapshot = [];
  displayed = { text: 0, audio: 0, mixed: 0 };
  index = 0;
  lastAnswer = null;
};

/** Los fixtures dicen lo que dicen las pruebas: r es reformulación, p y d enseñan. */
export const fixturesAsInTests = () => !TEACHABLE.r && TEACHABLE.p && TEACHABLE.d;

/** Toda tarjeta vive en una caja 1..5. */
export const boxesInRange = () => IDS.every((id) => box[id] >= 1 && box[id] <= 5);

/** Ningún repaso queda fechado en el futuro. */
export const lastNotInFuture = () => IDS.every((id) => last[id] <= today);

/** La cola nunca muestra una reformulación. */
export const poolsOnlyTeachable = () =>
  (["text", "audio", "mixed"] as Mode[]).every((m) => pools[m].every((s) => TEACHABLE[s.id]));

/** Las más frágiles primero: cola ordenada por caja ascendente. */
export const poolsSortedByBox = () =>
  (["text", "audio", "mixed"] as Mode[]).every((m) => pools[m].every((s, i) => i === 0 || pools[m][i - 1].box <= s.box));

/**
 * El selector dice la verdad: lo que promete el conteo de un modo es lo que
 * trae su cola (hasta el tope de la sesión). Comentario de countDueByMode.
 */
export const selectorTellsTruth = () =>
  !open ||
  (["text", "audio", "mixed"] as Mode[]).every((m) => pools[m].length === Math.min(counts[m], SESSION_LIMIT));

/** Abre donde hay algo vencido, no en un «Text (0)» vacío (initialReviewMode). */
export const opensWhereSomethingIsDue = () => !openedOnEmptyMode;

/** Leitner: acertar sube una caja (tope 5), fallar vuelve a la 1. */
export const leitnerStep = () =>
  lastAnswer === null ||
  lastAnswer.boxAfter === (lastAnswer.correct ? Math.min(lastAnswer.boxBefore + 1, 5) : 1);

/** Sólo se repasa una tarjeta vencida. */
export const onlyDueCardsAreAnswered = () => lastAnswer === null || lastAnswer.wasDue;

/** «Vuelve en N días» coincide con el intervalo de la caja en la que quedó. */
export const promiseMatchesSchedule = () =>
  lastAnswer === null || lastAnswer.promisedDays === BOX_INTERVALS_DAYS[lastAnswer.boxAfter as LeitnerBox];

const openClips = (): ReadonlySet<string> | undefined =>
  openClipsKnown ? new Set(openClipOnDisk ? [CLIP] : []) : undefined;

const asCard = (sn: Snap): SrsCard => ({
  id: sn.id,
  ...CONTENT[sn.id],
  box: sn.box,
  lastReviewedDay: sn.last,
  ...(sn.id === "d" ? { audioId: CLIP } : {}),
});

/** Lo que pinta el selector en cada render: foto al abrir menos las respondidas. */
const refreshSelector = () => {
  const c = countDueByMode(openSnapshot.map(asCard), openDay, openClips(), new Set<string>(answeredIds));
  displayed = { text: c.text, audio: c.audio, mixed: c.mixed };
};

/**
 * Tras responder o cambiar de modo, el número del selector es lo que de verdad
 * sigue vencido en el repositorio. Se compara el mismo día y con lo que la
 * pantalla sabe de los clips: un cambio de día o un clip borrado con la
 * pantalla abierta son otra pregunta. (La verdad usa el descarte precalculado:
 * isTeachableCard no puede evaluarse dentro de una invariante.)
 */
export const selectorCountsWhatIsDue = () => {
  if (!open || today !== openDay) return true;
  const due = (dueCards(IDS.map(card), today) as SrsCard[]).filter((c) => TEACHABLE[c.id as Id]);
  const clips = openClips();
  return (
    displayed.text === filterByMode(due, "text", clips).length &&
    displayed.audio === filterByMode(due, "audio", clips).length &&
    displayed.mixed === due.length
  );
};
