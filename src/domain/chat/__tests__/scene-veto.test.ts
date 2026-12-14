/**
 * Veto del turno (#406): por qué el agente rechaza una respuesta válida.
 */
import { describe, expect, it } from "vitest";
import { sceneVeto } from "../scene-veto";

const FACTS = "The demo is at 10 AM. Standup starts at 9:30 AM.";

describe("sceneVeto", () => {
  it("sin hechos ni estado no veta", () => {
    expect(sceneVeto("Nice. What do you do today?", { state: null, facts: "", learnerMessage: "Hi." })).toBeNull();
  });

  it("veta una hora que contradice los hechos", () => {
    expect(sceneVeto("The demo is at 3 PM.", { state: null, facts: FACTS, learnerMessage: "When is the demo?" })).toBe("time-drift");
  });

  // El banco: «Is the demo still at 2 PM?» → «The demo is at 10 AM, not 2 PM.»
  // se vetaba dos veces y el turno caía en la frase de recuperación.
  it("no veta la hora que el aprendiz acaba de decir: corregirla es citarla", () => {
    expect(
      sceneVeto("The demo is at 10 AM, not 2 PM. Writing tests sounds good.", {
        state: null,
        facts: FACTS,
        learnerMessage: "Today I will write tests. Is the demo still at 2 PM?",
      }),
    ).toBeNull();
  });

  it("sigue vetando una hora nueva aunque el aprendiz haya dicho otra", () => {
    expect(
      sceneVeto("The demo is at 4 PM, not 2 PM.", { state: null, facts: FACTS, learnerMessage: "Is the demo at 2 PM?" }),
    ).toBe("time-drift");
  });

  it("una re-pregunta de un ítem cubierto se nombra como tal", () => {
    const state = {
      covered: [{ id: "yesterday", reaskMarkers: /yesterday/i }],
      pending: [{ id: "today", reaskMarkers: /today/i }],
    } as unknown as Parameters<typeof sceneVeto>[1]["state"];
    expect(sceneVeto("What did you do yesterday?", { state, facts: "", learnerMessage: "I fixed the login." })).toBe("reask-covered");
    expect(sceneVeto("What will you do today?", { state, facts: "", learnerMessage: "I fixed the login." })).toBeNull();
  });

  // #406, code review en el banco: el aprendiz acaba de decir «unit tests» y la
  // persona pregunta por ESOS tests. Seguir lo recién dicho no es re-preguntar.
  describe("seguir lo que el aprendiz acaba de decir", () => {
    const state = {
      covered: [{ id: "tests", reaskMarkers: /\bmissing\b|\bweak\b|\btests?\b|\bdocs?\b/i }],
      pending: [{ id: "next", reaskMarkers: /\bnext\b/i }],
    } as unknown as Parameters<typeof sceneVeto>[1]["state"];

    it("no veta la repregunta que retoma sus palabras", () => {
      expect(
        sceneVeto("Unit tests are always welcome, Raul. What specific edge cases are those validation rules designed to catch?", {
          state,
          facts: "",
          learnerMessage: "I added unit tests for the new validation rules.",
        }),
      ).toBeNull();
    });

    it("sigue vetando si la pregunta no retoma nada de lo que dijo", () => {
      expect(
        sceneVeto("Okay. Which tests are missing in this pull request?", { state, facts: "", learnerMessage: "Okay." }),
      ).toBe("reask-covered");
    });

    it("una sola palabra en común no alcanza", () => {
      expect(
        sceneVeto("Which docs and tests are missing?", { state, facts: "", learnerMessage: "I wrote tests yesterday." }),
      ).toBe("reask-covered");
    });
  });
});
