import { describe, it, expect } from "vitest";
import { checkC1Reply } from "../c1-reply-check";

describe("checkC1Reply — turno hablado también en el nivel más alto", () => {
  it("acepta inglés rico e idiomático", () => {
    const reply =
      "Fair enough, though I'd push back on the timeline. If we'd flagged this a sprint ago, we wouldn't be scrambling now, would we?";
    expect(checkC1Reply(reply).ok).toBe(true);
  });

  it("acepta dos preguntas en el turno", () => {
    expect(checkC1Reply("So what tipped you off? And who else has seen it?").ok).toBe(true);
  });

  it("rechaza una oración de más de 35 palabras: es un texto, no un turno hablado", () => {
    const long = `Well, ${Array.from({ length: 36 }, () => "really").join(" ")} that is it.`;
    expect(checkC1Reply(long).violations).toContain("sentence-too-long");
  });

  it("rechaza tres preguntas en un turno", () => {
    expect(checkC1Reply("Why now? Who approved it? What is the plan?").violations).toContain("multiple-questions");
  });

  it("rechaza salir del inglés", () => {
    expect(checkC1Reply("Claro, podemos hablar en español si prefieres hoy mismo.").violations).toContain("not-english");
  });
});
