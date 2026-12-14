import { describe, it, expect } from "vitest";
import { checkA1Reply } from "../a1-reply-check";
import { checkA2Reply } from "../a2-reply-check";
import { checkB2Reply } from "../b2-reply-check";
import { countQuestions } from "../reply-style-check";

// Batería promptfoo del 2026-12-14: A1 y A2 fallaban en «pedir ayuda» por la
// pregunta doble unida con «and», que el verificador no veía (un solo «?»).
describe("countQuestions — cuántas cosas pregunta un turno", () => {
  it("cuenta una pregunta simple", () => {
    expect(countQuestions("Nice work. What will you do today?")).toBe(1);
  });

  it("cuenta dos preguntas separadas", () => {
    expect(countQuestions("Did it fail? What did the log say?")).toBe(2);
  });

  it("cuenta como dos la pregunta doble unida con «and»", () => {
    expect(countQuestions("What did you expect, and what happened instead?")).toBe(2);
  });

  it("no cuenta como doble una alternativa («A or B?»)", () => {
    expect(countQuestions("Should we clean it first, or add the new feature first?")).toBe(1);
  });

  it("no cuenta el «and» que une sustantivos", () => {
    expect(countQuestions("Do you use Java and Spring?")).toBe(1);
  });

  it("no cuenta la coletilla de confirmación («..., right?»)", () => {
    expect(countQuestions("So you are blocked by the other team, right? What did you try?")).toBe(1);
  });

  // Batería B1 del 2026-12-14: la coletilla venía tras una cita y contaba como pregunta.
  it("no cuenta la coletilla que sigue a una cita («\"fix this,\" right?»)", () => {
    expect(countQuestions('I only wrote "fix this," right? Which comment confused you most?')).toBe(1);
  });

  it("no cuenta como doble «..., but how ...?»", () => {
    expect(countQuestions("Serverless is big now, but how does your team use it?")).toBe(1);
  });

  it("no cuenta afirmaciones", () => {
    expect(countQuestions("I see what you mean and how it works.")).toBe(0);
  });
});

describe("una pregunta por turno en los niveles básicos", () => {
  const doble = "Okay, we can fix it. What did you expect, and what happened instead?";

  it.each([
    ["A1", checkA1Reply],
    ["A2", checkA2Reply],
  ] as const)("%s rechaza la pregunta doble", (_level, check) => {
    const r = check(doble);
    expect(r.violations).toContain("multiple-questions");
    expect(r.metrics.questions).toBe(2);
  });

  it("A1 y A2 aceptan una sola pregunta", () => {
    expect(checkA1Reply("Okay, we can fix it. What is the error?").ok).toBe(true);
    expect(checkA2Reply("Okay, we can fix it. What did the test say?").ok).toBe(true);
  });

  it("B2 tolera dos preguntas, no tres", () => {
    expect(checkB2Reply(doble).ok).toBe(true);
    expect(
      checkB2Reply("Why now? What changed since Monday, and who signed off on it?").violations,
    ).toContain("multiple-questions");
  });

  // #405: «And who…» al INICIO de una oración es una pregunta, no dos pegadas.
  it("una pregunta que empieza con «And» cuenta una sola vez", () => {
    expect(countQuestions("So what tipped you off? And who else has seen it?")).toBe(2);
  });
});
