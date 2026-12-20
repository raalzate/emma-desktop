/**
 * Modelo TLA-ts del onboarding conversacional (runAgenticOnboarding).
 *
 * Cada turno del bucle real es UNA acción atómica: el modelo explora toda
 * combinación de lo que el LLM extrae en el turno y de si la extracción
 * estricta de rescate encuentra el dato. Las reglas de contexto (faltantes,
 * fusión, completitud) son las del dominio, importadas sin copiar.
 *
 * Fuera del modelo: el texto de los mensajes, el timeout (equivale a un turno
 * sin extracción), `yearsInRole` (no es obligatorio) y la persistencia.
 */
import {
  isContextComplete,
  mergeContext,
  missingFields,
  REQUIRED_FIELDS,
  type OnboardingContext,
} from "../src/domain/onboarding/agentic-onboarding";

type Field = "name" | "role" | "techStack" | "skills";

/** Lo que un turno del LLM puede dejar en `DATA:`: el dato, ruido o nada. */
type Extraction = {
  name: "" | "x" | "Ana";
  role: "" | "Dev";
  techStack: "" | "React";
  skills: "" | "Talks";
};

// Espejo de las constantes de agentic-onboarding-use-case.ts.
const MAX_ATTEMPTS_PER_FIELD = 2;
const MAX_TURNS = 12;

/** Perfil retomado: cualquier combinación de campos ya guardados. */
let ctx: { name: "" | "Ana"; role: "" | "Dev"; techStack: "" | "React"; skills: "" | "Talks" };
let attempts = { name: 0, role: 0, techStack: 0, skills: 0 };
let givenUp = { name: false, role: false, techStack: false, skills: false };
let turn = 0;
let finished = false;
let markedCompleted = false;
let stopReason: "none" | "complete" | "nothing-left" | "max-turns" = "none";

const asContext = (c: typeof ctx): OnboardingContext => {
  const out: OnboardingContext = {};
  if (c.name !== "") out.name = c.name;
  if (c.role !== "") out.role = c.role;
  if (c.techStack !== "") out.techStack = c.techStack;
  if (c.skills !== "") out.skills = c.skills;
  return out;
};

const fromContext = (c: OnboardingContext): typeof ctx => ({
  name: c.name === "Ana" ? "Ana" : "",
  role: c.role === "Dev" ? "Dev" : "",
  techStack: c.techStack === "React" ? "React" : "",
  skills: c.skills === "Talks" ? "Talks" : "",
});

const sample: Record<Field, string> = { name: "Ana", role: "Dev", techStack: "React", skills: "Talks" };

const finish = (reason: "complete" | "nothing-left" | "max-turns") => {
  finished = true;
  stopReason = reason;
  markedCompleted = isContextComplete(asContext(ctx));
};

/**
 * Un turno del bucle: pregunta, el LLM extrae, rescate estricto, tope por campo.
 * @fair — supuesto: el aprendiz siempre termina respondiendo (io.ask resuelve).
 */
export const playTurn = (extracted: Extraction, rescueFindsIt: boolean) => {
  if (finished) return;
  if (isContextComplete(asContext(ctx))) return finish("complete");
  if (turn >= MAX_TURNS) return finish("max-turns");

  const target = missingFields(asContext(ctx)).find((f) => !givenUp[f as Field]) as Field | undefined;
  if (target === undefined) return finish("nothing-left");

  const attemptNumber = attempts[target] + 1;
  attempts[target] = attemptNumber;

  const data: OnboardingContext = {};
  if (extracted.name !== "") data.name = extracted.name;
  if (extracted.role !== "") data.role = extracted.role;
  if (extracted.techStack !== "") data.techStack = extracted.techStack;
  if (extracted.skills !== "") data.skills = extracted.skills;
  let next = mergeContext(asContext(ctx), data);

  if (missingFields(next).includes(target) && rescueFindsIt) {
    next = mergeContext(next, { [target]: sample[target] });
  }
  ctx = fromContext(next);

  if (missingFields(next).includes(target) && attemptNumber >= MAX_ATTEMPTS_PER_FIELD) {
    givenUp[target] = true;
  }
  turn = turn + 1;
  if (isContextComplete(next)) finish("complete");
};

/** Solo se marca completado con los cuatro campos obligatorios. */
export const completedOnlyWhenFull = () => !markedCompleted || missingFields(asContext(ctx)).length === 0;

/** Ningún campo se pregunta más veces que el tope. */
export const attemptsWithinCap = () =>
  REQUIRED_FIELDS.every((f) => attempts[f as Field] <= MAX_ATTEMPTS_PER_FIELD);

/**
 * Un campo abandonado no se vuelve a preguntar. (Sí puede capturarse después,
 * si el aprendiz lo menciona contestando otra cosa: eso es deseado.)
 * @always
 */
export const givenUpIsNeverAskedAgain = (before: {
  givenUp: typeof givenUp;
  attempts: typeof attempts;
}) => REQUIRED_FIELDS.every((f) => !before.givenUp[f as Field] || attempts[f as Field] === before.attempts[f as Field]);

/** El tope de 12 turnos nunca es el que corta: antes se completa o se abandona. */
export const turnCapNeverBinds = () => stopReason !== "max-turns";

/** Una pausa (sin completar) implica que algún campo se abandonó. */
export const pauseMeansGivenUp = () =>
  !finished || markedCompleted || REQUIRED_FIELDS.some((f) => givenUp[f as Field]);

/**
 * Un dato ya capturado no se pierde en un turno posterior.
 * @always
 */
export const capturedStaysCaptured = (before: { ctx: typeof ctx }) =>
  REQUIRED_FIELDS.every((f) => before.ctx[f as Field] === "" || ctx[f as Field] !== "");

/**
 * Con el aprendiz respondiendo, el onboarding termina (completo o en pausa).
 * @eventually
 */
export const alwaysEnds = () => finished;
