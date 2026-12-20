/**
 * Pasos del perfil que recoge el onboarding conversacional.
 *
 * El nivel de inglés NO se pregunta: todos arrancan en A1 y suben por escenarios.
 * Los 6 pasos van en orden fijo.
 */

export const ONBOARDING_STEPS = [
  "name",
  "age",
  "role",
  "years_in_role",
  "tech_stack",
  "skills",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
