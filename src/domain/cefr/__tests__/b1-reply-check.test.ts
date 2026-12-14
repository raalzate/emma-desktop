import { describe, it, expect } from "vitest";
import { checkA2Reply } from "../a2-reply-check";
import { checkB1Reply } from "../b1-reply-check";
import { checkB2Reply } from "../b2-reply-check";

describe("b1-reply-check — ¿la respuesta de la persona es apta para un B1?", () => {
  it("acepta vocabulario profesional cotidiano con un modismo común", () => {
    const reply = "Fair point, Laura. I've been working on that ticket since Monday. How long do you think it will take?";
    expect(checkB1Reply(reply).ok).toBe(true);
    // A2 no admite el modismo: es lo que separa los dos niveles.
    expect(checkA2Reply(reply).ok).toBe(false);
  });

  it("tolera oraciones de hasta 25 palabras", () => {
    const r = checkB1Reply(
      "That makes sense, and since the API is not ready yet we should probably move the demo to Thursday or Friday.",
    );
    expect(r.metrics.maxWordsPerSentence).toBeGreaterThan(20);
    expect(r.ok).toBe(true);
  });

  it("rechaza una oración de más de 25 palabras que B2 todavía acepta", () => {
    const reply =
      "I see why you want to ship it this week, but if the migration fails halfway through we will have no clean way to roll it back.";
    expect(checkB1Reply(reply).violations).toContain("sentence-too-long");
    expect(checkB2Reply(reply).ok).toBe(true);
  });

  it("pide una sola pregunta por turno", () => {
    const r = checkB1Reply("Good, that helps. What did you try first, and when do you need it fixed?");
    expect(r.violations).toContain("multiple-questions");
  });

  it("rechaza español, fuga de identidad y correcciones", () => {
    expect(checkB1Reply("Claro, te ayudo con eso.").violations).toContain("not-english");
    expect(checkB1Reply("As an AI, I can't join the meeting.").violations).toContain("identity-leak");
    expect(checkB1Reply('You should say "I went", not "I goed".').violations).toContain("corrects-learner");
  });

  it("rechaza respuestas vacías", () => {
    expect(checkB1Reply("").violations).toEqual(["empty"]);
  });
});
