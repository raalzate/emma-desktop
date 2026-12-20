/**
 * Modelo TLA-ts de la progresión de nivel (EvaluateProgressionUseCase.execute,
 * llamado al cerrar cada simulación desde use-finish-session).
 *
 * `execute` es async y escribe en tres almacenes por separado: el estado de
 * progresión (repo), el nivel (perfil) y el archivo del historial. Cada
 * escritura es una acción, y `appClosed` puede cortar entre ellas (la app se
 * cierra o una escritura falla). Una promoción se escribe primero como
 * intención (`pendingFrom` en el repo) y se borra al final; si quedó a medias,
 * la sesión siguiente la completa antes de evaluar (`finishPromotion`).
 *
 * Las reglas puras (isPass, isPromotionReady, nextLevel, archiveForLevelUp)
 * son las del dominio, importadas sin copiar; `nextState` y el orden de las
 * escrituras son privados del caso de uso y se replican abajo.
 *
 * Fuera del modelo: el contenido de las conversaciones, la ruta de escenarios
 * (markPassed) y la XP.
 */
import { CEFR_LADDER, nextLevel, type CefrLevel } from "../src/domain/cefr/cefr-ladder";
import { isPass, isPromotionReady } from "../src/domain/progression/promotion-policy";
import { archiveForLevelUp, type ChatConversation } from "../src/domain/chat/chat-conversation";

type ConvStatus = "none" | "active" | "archived";
/** Punto de `execute` en el que está la sesión en curso. */
type Step = "idle" | "recProfile" | "recArchive" | "recClear" | "evaluate" | "profile" | "archive" | "clear";

/** Perfil: fuente de verdad del nivel (lo lee el caller y lo pasa a execute). */
let profileLevel: CefrLevel = "A1";
/** Repo de progresión, tal como quedó escrito. */
let repoLevel: CefrLevel = "A1";
let streak = 0;
let repoPending: CefrLevel | null = null;
/** Una conversación como mucho por nivel: alcanza para ver qué se archiva. */
let convs: Record<CefrLevel, ConvStatus> = { A1: "none", A2: "none", B1: "none", B2: "none", C1: "none" };

/** Sesión en curso: paso, nivel que pasó el caller y veredicto. */
let step: Step = "idle";
let callerLevel: CefrLevel = "A1";
let sessionPassed = false;
let recovered = false;
/** La recuperación en curso es la del arranque (recover), no la de una sesión. */
let atStartup = false;
/** Fantasma: true solo en el paso que ejecutó `evaluate` (no en un corte). */
let justEvaluated = false;

/** Fantasmas: nivel ganado y aprobados seguidos desde la última promoción o reprobado. */
let earnedLevel: CefrLevel = "A1";
let ghostRun = 0;

const rank = (l: CefrLevel) => CEFR_LADDER.indexOf(l);

const toConversations = (c: typeof convs): ChatConversation[] =>
  CEFR_LADDER.filter((l) => c[l] !== "none").map((l) => ({
    id: l,
    title: l,
    scenarioType: "meeting",
    level: l,
    messages: [],
    turnCount: 0,
    createdAt: 0,
    updatedAt: 0,
    ...(c[l] === "archived" ? { archived: { level: l, at: "t0" } } : {}),
  }));

const fromConversations = (list: ChatConversation[]): typeof convs => {
  const out: typeof convs = { A1: "none", A2: "none", B1: "none", B2: "none", C1: "none" };
  for (const c of list) out[c.level as CefrLevel] = c.archived ? "archived" : "active";
  return out;
};

const archive = (from: CefrLevel) => {
  convs = fromConversations(archiveForLevelUp(toConversations(convs), from, "t1"));
};

/** El aprendiz abre una simulación en su nivel actual. */
export const startConversation = () => {
  justEvaluated = false;
  if (step !== "idle") return;
  if (convs[profileLevel] !== "none") return;
  convs[profileLevel] = "active";
};

/**
 * Cierre de sesión: el caller pasa el nivel del perfil; execute lee el repo.
 * Los valores de turnos y errores cruzan MIN_TURNS_TO_COUNT y la barra de cada nivel.
 */
export const finishSession = (turns: 4 | 5 | 10, errors: 0 | 1 | 2 | 3 | 5) => {
  justEvaluated = false;
  if (step !== "idle") return;
  atStartup = false;
  callerLevel = profileLevel;
  sessionPassed = isPass({ turns, errors }, callerLevel);
  recovered = repoPending !== null;
  step = recovered ? "recProfile" : "evaluate";
};

/** createEmmaRuntime → recover: completa la promoción a medias al arrancar la app. */
export const appStarts = () => {
  justEvaluated = false;
  if (step !== "idle" || repoPending === null) return;
  atStartup = true;
  step = "recProfile";
};

/** finishPromotion: setEnglishLevel(prior.level). */
export const recoverProfile = () => {
  justEvaluated = false;
  if (step !== "recProfile") return;
  profileLevel = repoLevel;
  step = "recArchive";
};

/** finishPromotion: archive(pendingFrom). */
export const recoverArchive = () => {
  justEvaluated = false;
  if (step !== "recArchive" || repoPending === null) return;
  archive(repoPending);
  step = "recClear";
};

/** finishPromotion: upsert sin la intención. */
export const recoverClear = () => {
  justEvaluated = false;
  if (step !== "recClear") return;
  repoPending = null;
  step = atStartup ? "idle" : "evaluate";
};

/** nextState + la primera escritura (upsert del estado, o de la intención si promueve). */
export const evaluate = () => {
  if (step !== "evaluate") return;
  justEvaluated = true;
  const level = recovered ? repoLevel : callerLevel;
  const next = sessionPassed ? streak + 1 : 0;
  const promotedLevel = isPromotionReady(next) ? nextLevel(level) : null;

  ghostRun = sessionPassed ? ghostRun + 1 : 0;
  repoLevel = promotedLevel ?? level;
  streak = promotedLevel ? 0 : next;
  if (promotedLevel === null) {
    step = "idle";
    return;
  }
  earnedLevel = promotedLevel;
  ghostRun = 0;
  repoPending = level;
  step = "profile";
};

/** promote, paso 2: profile.setEnglishLevel. */
export const writeProfileLevel = () => {
  justEvaluated = false;
  if (step !== "profile") return;
  profileLevel = repoLevel;
  step = "archive";
};

/** promote, paso 3: ArchiveHistoryOnLevelUpUseCase.execute(fromLevel). */
export const archiveHistory = () => {
  justEvaluated = false;
  if (step !== "archive" || repoPending === null) return;
  archive(repoPending);
  step = "clear";
};

/** promote, paso 4: upsert sin la intención. */
export const clearIntent = () => {
  justEvaluated = false;
  if (step !== "clear") return;
  repoPending = null;
  step = "idle";
};

/** La app se cierra (o una escritura rechaza) en cualquier punto de execute. */
export const appClosed = () => {
  justEvaluated = false;
  if (step === "idle") return;
  step = "idle";
};

/**
 * En C1 la racha sigue creciendo (lo fija el test «no promueve en el tope
 * pero conserva la racha»): este corte acota la búsqueda, no es una regla.
 * @constraint
 */
export const boundedStreak = () => streak <= 4 && ghostRun <= 6;

/** En reposo: sin sesión en curso ni promoción a medias. */
const atRest = () => step === "idle" && repoPending === null;

/** Por debajo del tope la racha guardada nunca llega al umbral sin promover. */
export const streakBelowThresholdUnderTop = () => repoLevel === "C1" || !isPromotionReady(streak);

/**
 * En reposo y bajo el tope, la racha guardada cuenta todos los aprobados
 * seguidos desde la última promoción: ningún aprobado se pierde.
 */
export const noApprovedSessionLost = () => !atRest() || repoLevel === "C1" || streak === ghostRun;

/** En reposo, el perfil tiene el nivel ganado: ninguna promoción se pierde. */
export const noPromotionLost = () => !atRest() || profileLevel === earnedLevel;

/** El perfil nunca va por delante del nivel ganado. */
export const profileNeverAhead = () => rank(profileLevel) <= rank(earnedLevel);

/** En reposo, ninguna conversación de un nivel superado queda activa (FR-008). */
export const lowerLevelsArchivedAtRest = () =>
  !atRest() || CEFR_LADDER.every((l) => rank(l) >= rank(profileLevel) || convs[l] !== "active");

/**
 * Sin promoción doble: solo se gana un nivel con el umbral de aprobados seguidos.
 * @always
 */
export const noDoublePromotion = (before: { earnedLevel: CefrLevel; ghostRun: number }) =>
  earnedLevel === before.earnedLevel ||
  (earnedLevel === nextLevel(before.earnedLevel) && isPromotionReady(before.ghostRun + 1));

/**
 * El nivel del perfil nunca baja ni salta: queda igual o pasa al siguiente.
 * @always
 */
export const levelStepsByOne = (before: { profileLevel: CefrLevel }) =>
  profileLevel === before.profileLevel || profileLevel === nextLevel(before.profileLevel);

/**
 * Al evaluar, reprobar deja la racha en 0; aprobar la sube en 1 o promueve (racha 0).
 * @always
 */
export const streakFollowsVerdict = (before: { streak: number }) =>
  !justEvaluated ||
  (sessionPassed ? streak === before.streak + 1 || streak === 0 : streak === 0);

/**
 * Solo se archiva al promover o al completar una promoción a medias.
 * @always
 */
export const archiveOnlyOnPromotion = (before: { convs: typeof convs; step: Step }) =>
  before.step === "archive" ||
  before.step === "recArchive" ||
  CEFR_LADDER.every((l) => before.convs[l] !== "active" || convs[l] !== "archived");
