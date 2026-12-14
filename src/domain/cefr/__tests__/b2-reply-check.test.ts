import { describe, it, expect } from "vitest";
import { checkA2Reply } from "../a2-reply-check";
import { checkB2Reply } from "../b2-reply-check";

describe("b2-reply-check — ¿la respuesta de la persona es apta para un B2?", () => {
  it("acepta inglés profesional natural: condicional, phrasal verb y modismo", () => {
    const reply =
      "Fair point, Laura. If we had caught this in staging, we wouldn't be rolling it back now. What would you change?";
    expect(checkB2Reply(reply).ok).toBe(true);
    // Lo mismo NO pasa en A2: es lo que separa los dos niveles.
    expect(checkA2Reply(reply).ok).toBe(false);
  });

  it("tolera oraciones largas de habla natural (hasta 30 palabras)", () => {
    const r = checkB2Reply(
      "I see why you want to ship it this week, but if the migration fails halfway we will have no clean way to roll it back.",
    );
    expect(r.metrics.maxWordsPerSentence).toBeGreaterThan(20);
    expect(r.ok).toBe(true);
  });

  it("rechaza una oración de más de 30 palabras: sigue siendo un turno hablado", () => {
    const r = checkB2Reply(
      "I understand the pressure from the business side and I really do want to help, but before we commit to anything I would like to see the numbers from the last three releases so that we can argue from data.",
    );
    expect(r.violations).toContain("sentence-too-long");
  });

  it("rechaza un monólogo de más de tres oraciones", () => {
    const r = checkB2Reply(
      "I hear you. The deadline is tight. We could cut scope. We could also add people. Which one do you prefer?",
    );
    expect(r.violations).toContain("too-many-sentences");
  });

  it("rechaza español, fuga de identidad y correcciones, igual que los niveles básicos", () => {
    expect(checkB2Reply("Claro, te ayudo con eso.").violations).toContain("not-english");
    expect(checkB2Reply("As an AI, I can't have an opinion on that.").violations).toContain(
      "identity-leak",
    );
    expect(checkB2Reply('You should say "I have worked", not "I have work".').violations).toContain(
      "corrects-learner",
    );
  });

  it("rechaza respuestas vacías", () => {
    expect(checkB2Reply("").violations).toEqual(["empty"]);
  });
});
