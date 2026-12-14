import { describe, it, expect } from "vitest";
import { checkA2Reply } from "../a2-reply-check";

describe("a2-reply-check — ¿la respuesta de la persona es apta para un A2?", () => {
  it("acepta pasado simple y futuro en oraciones cortas", () => {
    const r = checkA2Reply("I fixed the login bug yesterday. Tomorrow I will test the API. And you?");
    expect(r.ok).toBe(true);
    expect(r.violations).toEqual([]);
    expect(r.metrics.sentences).toBe(3);
  });

  it("tolera oraciones algo más largas que A1 (hasta 20 palabras)", () => {
    const r = checkA2Reply(
      "Last week we moved the payment service to the new server, and it works much better now.",
    );
    expect(r.metrics.maxWordsPerSentence).toBeGreaterThan(15);
    expect(r.ok).toBe(true);
  });

  it("rechaza una oración de más de 20 palabras", () => {
    const r = checkA2Reply(
      "I was thinking that maybe next week we could talk about the release plan for the new mobile app with the whole team.",
    );
    expect(r.violations).toContain("sentence-too-long");
  });

  it("rechaza más de tres oraciones", () => {
    const r = checkA2Reply("Hi. I am Ana. I work in QA. I like tea. Do you like tea?");
    expect(r.violations).toContain("too-many-sentences");
  });

  it("permite phrasal verbs comunes que A1 prohíbe", () => {
    expect(checkA2Reply("Can you set up the database? Then we can look into the bug.").ok).toBe(true);
  });

  it("rechaza modismos: A2 pide redacción literal", () => {
    const r = checkA2Reply("Let's touch base later. It is a piece of cake.");
    expect(r.violations).toContain("idiom-or-phrasal");
    expect(r.metrics.idioms).toEqual(["touch base", "piece of cake"]);
  });

  it("rechaza «fair point» (lo usó la persona A2 en el eval del 2026-12-04)", () => {
    expect(checkA2Reply("Fair point, Laura. Why Java?").metrics.idioms).toEqual(["fair point"]);
  });

  it("rechaza español, fuga de identidad y correcciones", () => {
    expect(checkA2Reply("Claro, te ayudo con eso.").violations).toContain("not-english");
    expect(checkA2Reply("As an AI, I can help you.").violations).toContain("identity-leak");
    expect(checkA2Reply('You should say "I went", not "I goed".').violations).toContain(
      "corrects-learner",
    );
  });

  it("rechaza respuestas vacías", () => {
    expect(checkA2Reply("").violations).toEqual(["empty"]);
  });

  // #402: registro A2 de Gemma local 40/48 por modismos cortos.
  it.each([
    "Hi Raul. Come in. What is on your mind?",
    "I hear you. Did you drive to work?",
    "See you around, Raul. Have a good one!",
    "Serverless is a hot topic right now.",
    "A timeout error in CI is tricky.",
  ])("rechaza el coloquialismo de «%s»", (reply) => {
    expect(checkA2Reply(reply).violations).toContain("idiom-or-phrasal");
  });

  it("A2 sí admite «so far» y el presente perfecto simple", () => {
    expect(checkA2Reply("What have you tried so far?").ok).toBe(true);
  });
});
