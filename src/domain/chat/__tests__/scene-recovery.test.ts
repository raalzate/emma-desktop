/**
 * Continuación neutral (T7 de #323): cuando las dos generaciones del turno
 * fallan, la persona acusa recibo y devuelve el turno — sin re-preguntar lo
 * ya contestado, sin declarar amnesia y sin frases de otra escena.
 */
import { describe, expect, it } from "vitest";
import { checkA1Reply } from "@/domain/cefr/a1-reply-check";
import { ALL_CONTINUATIONS, neutralContinuation } from "../scene-recovery";

describe("neutralContinuation", () => {
  it("no es una pregunta repetida ni una línea amnésica", () => {
    const line = neutralContinuation("What did you do yesterday?");
    expect(line).not.toMatch(/train of thought|where were we|put it another way|yesterday/i);
    expect(line).not.toMatch(/\b(AI|model|EMMA)\b/);
  });

  it("no repite el último turno de la persona", () => {
    const first = neutralContinuation("");
    expect(neutralContinuation(first)).not.toBe(first);
  });

  it("no habla de bloqueos ni de tareas: sirve en cualquier escena", () => {
    for (const last of ["", ...ALL_CONTINUATIONS]) {
      expect(neutralContinuation(last)).not.toMatch(/block|plate|standup|ticket/i);
    }
  });

  // #402: un A1 también recibe la frase fija. «Got it», «a bit», «Go on» y
  // «that makes sense» no son de principiante.
  it.each(["A1", "A2"])("en %s toda continuación es apta para un principiante", (level) => {
    for (const last of ["", ...ALL_CONTINUATIONS]) {
      const line = neutralContinuation(last, level);
      expect(checkA1Reply(line).violations, line).toEqual([]);
      expect(line).not.toMatch(/got it|a bit|go on|makes sense/i);
    }
  });

  // #405: la versión llana en B1 o B2 suena a libro de texto (el juez de
  // registro la reprobó); desde B1 la persona habla natural.
  it.each(["B1", "B2", "C1", undefined])("en %s la continuación es de habla natural", (level) => {
    expect(neutralContinuation("", level)).toBe("Got it. Tell me a bit more about that.");
  });

  it("tampoco repite el último turno en los niveles iniciales", () => {
    const first = neutralContinuation("", "A1");
    expect(neutralContinuation(first, "A1")).not.toBe(first);
  });
});
