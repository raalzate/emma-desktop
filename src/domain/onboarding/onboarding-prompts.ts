/**
 * API pública de las preguntas del onboarding.
 */

import { ONBOARDING_STEPS } from "@/domain/onboarding/onboarding-state";
import { TEMPLATES, type QuestionContext } from "@/domain/onboarding/onboarding-prompts-data";

// `resume` no es un paso, pero se admite como frase de bienvenida al retomar.
const ALLOWED_STEPS: readonly string[] = [...ONBOARDING_STEPS, "resume"];

/**
 * Pregunta cálida y personalizada para el paso dado.
 * @param attempt 0 = frase principal, 1 = reintento más suave.
 */
export function getQuestion(step: string, context: QuestionContext, attempt = 0): string {
  if (!ALLOWED_STEPS.includes(step)) {
    throw new Error(`Unknown step: '${step}'. Must be one of ${ALLOWED_STEPS.join(", ")}.`);
  }
  if (attempt !== 0 && attempt !== 1) {
    throw new Error(`Invalid attempt: ${attempt}. Must be 0 or 1.`);
  }
  const [primary, retry] = TEMPLATES[step];
  return (attempt === 0 ? primary : retry)(context);
}
