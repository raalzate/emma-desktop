/**
 * Modelo TLA-ts de la gamificación (#216): XP, nivel de jugador, racha diaria,
 * meta del día y logros.
 *
 * Lo único que se guarda son eventos de XP; todo lo demás se deriva. Cada
 * premio es UNA acción atómica, como en la app: `awardActivities` encadena los
 * premios en una cola, así que dos premios nunca se pisan. La acción repite el
 * cuerpo de `awardXp` (async, que TLA-ts no llama) con las funciones puras
 * del dominio, sin copiarlas.
 *
 * El entorno es adverso a propósito: el reloj puede retroceder un día
 * (corrección manual, cambio de zona) y cada premio se guarda como lo hace el
 * repositorio, compactando con la función real (`compactEvents`, tope reducido
 * a 2 para alcanzarlo). Ninguno de los dos puede bajar el XP, revocar un logro
 * ni hacer que se celebre otra vez.
 *
 * Cota de búsqueda (no es regla de la app): el reloj retrocede como mucho una
 * vez por corrida; un segundo retroceso no agrega casos nuevos al defecto
 * (el logro ya ganado tiene que sobrevivir a cualquier retroceso, y uno basta
 * para revocarlo con el código viejo).
 *
 * Supuestos y fuera del modelo: días 0..2 y a lo sumo 3 actividades (lo justo
 * para ganar «On fire» con tres días seguidos y luego retroceder el reloj); un repo
 * que falla (awardXp devuelve null y no se guarda nada) es un no-op; `at` es
 * constante porque ningún derivado lo lee. Los logros con
 * metas de 5 a 5 000 quedan fuera de alcance con estas cotas.
 */
import { achievementStatus } from "../src/domain/gamification/achievements";
import { compareSummaries, summarizeGamification } from "../src/domain/gamification/gamification-summary";
import { playerLevelFromXp, xpToReachLevel } from "../src/domain/gamification/player-level";
import { compactEvents, eventCount, eventsFor, type XpEvent } from "../src/domain/gamification/xp-event";
import { sessionActivities, xpBreakdown, type XpActivity } from "../src/domain/gamification/xp-rules";

const LAST_DAY = 2;
const MAX_EVENTS = 3;
const STORAGE_CAP = 2;

/** Qué premia la app, con valores que cruzan los umbrales de nivel y de meta. */
type Award =
  | "clean-session" // conversación sin errores: 40 XP, «clean»
  | "session-with-errors" // 30 XP
  | "passed-and-promoted" // conversación + escenario superado + subida MCER: 160 XP
  | "card-review"; // 3 XP

const activitiesFor = (award: Award): XpActivity[] => {
  if (award === "clean-session") return sessionActivities({ turns: 5, errors: 0, passed: false, promoted: false });
  if (award === "session-with-errors") return sessionActivities({ turns: 5, errors: 1, passed: false, promoted: false });
  if (award === "passed-and-promoted") return sessionActivities({ turns: 5, errors: 1, passed: true, promoted: true });
  return [{ kind: "review" }];
};

let today = 0;
let events: XpEvent[] = [];
/** Lo que la capa de celebración anunció, por id de logro. */
let celebrated: Record<string, number> = {};
/** Cuántas veces se anunció «meta del día cumplida», por día. */
let goalCelebrations: number[] = [0, 0, 0];
/** El XP que el anuncio muestra coincide con las líneas del desglose. */
let lastAwardConsistent = true;
// Derivados que la UI muestra, recalculados tras cada paso. Son función de
// (events, today), así que no agregan estados; las propiedades `@always` los
// comparan porque TLA-ts no evalúa `achievement.metric` dentro de ellas.
let totalXp = 0;
let unlocked: string[] = [];
let currentStreak = 0;

const refresh = () => {
  const s = summarizeGamification(events, today);
  totalXp = s.totalXp;
  unlocked = s.achievements.filter((a) => a.unlocked).map((a) => a.achievement.id);
  currentStreak = s.streak.current;
};

/** Un premio: mismo orden que awardXp (leer, agregar, comparar antes/después). */
export const award = (what: Award) => {
  const activities = activitiesFor(what);
  const stored = events.reduce((n, e) => n + eventCount(e), 0);
  if (stored + activities.length > MAX_EVENTS) return;
  const previous = events;
  const fresh = eventsFor(activities, { at: 0, day: today });
  events = [...compactEvents([...previous, ...fresh], STORAGE_CAP)];
  const diff = compareSummaries(summarizeGamification(previous, today), summarizeGamification(events, today));
  const linesXp = activities.flatMap(xpBreakdown).reduce((sum, line) => sum + line.xp, 0);
  lastAwardConsistent = diff.xpGained === linesXp;
  const next = { ...celebrated };
  for (const a of diff.newAchievements) next[a.id] = (next[a.id] ?? 0) + 1;
  celebrated = next;
  if (diff.goalJustMet) {
    const counts = [...goalCelebrations];
    counts[today] = counts[today] + 1;
    goalCelebrations = counts;
  }
  refresh();
};

/** Cuántas veces retrocedió el reloj (cota de búsqueda: a lo sumo una). */
let clockBacks = 0;

/** El reloj del sistema retrocede un día (corrección manual o zona horaria). */
export const clockGoesBack = () => {
  if (today === 0 || clockBacks >= 1) return;
  today = today - 1;
  clockBacks = clockBacks + 1;
  refresh();
};

/** Pasa la medianoche local. */
export const nextDay = () => {
  if (today >= LAST_DAY) return;
  today = today + 1;
  refresh();
};

const summary = () => summarizeGamification(events, today);
const practicedOn = (day: number) => events.some((e) => e.day === day);

/** El nivel de jugador es el de la curva 50·n·(n−1) para el XP total. */
export const levelMatchesCurve = () => {
  const s = summary();
  return (
    s.level.level === playerLevelFromXp(s.totalXp).level &&
    xpToReachLevel(s.level.level) <= s.totalXp &&
    s.totalXp < xpToReachLevel(s.level.level + 1)
  );
};

/** La meta del día suma solo lo ganado hoy. */
export const dailyGoalCountsToday = () =>
  summary().dailyGoal.earned === events.filter((e) => e.day === today).reduce((sum, e) => sum + e.xp, 0);

/** Compactar no cambia nada de lo que ve el aprendiz. */
export const compactionPreservesSummary = () =>
  JSON.stringify(summarizeGamification(compactEvents(events, STORAGE_CAP), today)) === JSON.stringify(summary());

/** Sin práctica hoy ni ayer, la racha actual es 0. */
export const streakResetsAfterMissedDay = () => practicedOn(today) || practicedOn(today - 1) || summary().streak.current === 0;

/** La racha actual nunca supera la mejor. */
export const currentWithinBest = () => summary().streak.current <= summary().streak.best;

/** El anuncio «+X XP» suma lo mismo que su desglose. */
export const awardShowsItsBreakdown = () => lastAwardConsistent;

/** Cada logro se celebra a lo sumo una vez. */
export const achievementCelebratedOnce = () => Object.values(celebrated).every((n) => n <= 1);

/** «Meta del día cumplida» se celebra a lo sumo una vez por día. */
export const goalCelebratedOncePerDay = () => goalCelebrations.every((n) => n <= 1);

/** Los derivados guardados coinciden con los que la UI recalcula. */
export const derivedInSync = () => {
  const s = summary();
  const ids = achievementStatus(s.stats).filter((a) => a.unlocked).map((a) => a.achievement.id);
  return s.totalXp === totalXp && s.streak.current === currentStreak && ids.join() === unlocked.join();
};

/**
 * El XP total nunca baja.
 * @always
 */
export const xpNeverDecreases = (before: { totalXp: number }) => totalXp >= before.totalXp;

/**
 * Un logro desbloqueado no se pierde.
 * @always
 */
export const achievementsNeverRevoked = (before: { unlocked: string[] }) =>
  before.unlocked.every((id) => unlocked.includes(id));

/**
 * Practicar o pasar la medianoche sube la racha de a un día como mucho. Si el
 * reloj retrocede, la racha actual se recalcula desde ese día con el mismo
 * historial (puede «volver» a un valor previo): eso no es progreso y queda
 * fuera de esta regla; lo que sí se exige siempre es que no se revoquen ni se
 * re-celebren logros.
 * @always
 */
export const streakGrowsByAtMostOne = (before: { currentStreak: number; today: number }) =>
  today < before.today || currentStreak <= before.currentStreak + 1;
