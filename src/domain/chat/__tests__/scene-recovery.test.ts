/**
 * Continuación neutral (T7 de #323): cuando las dos generaciones del turno
 * fallan, la persona acusa recibo y devuelve el turno — sin re-preguntar lo
 * ya contestado, sin declarar amnesia y sin frases de otra escena.
 */
import { describe, expect, it } from "vitest";
import { checkA1Reply } from "@/domain/cefr/a1-reply-check";
import { CONTINUATIONS, neutralContinuation } from "../scene-recovery";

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
    for (const last of ["", ...CONTINUATIONS]) {
      expect(neutralContinuation(last)).not.toMatch(/block|plate|standup|ticket/i);
    }
  });

  // #402: la frase fija es la misma para todos los niveles y un A1 también la
  // recibe. «Got it», «a bit», «Go on» y «that makes sense» no son de principiante.
  it("toda continuación es apta para un aprendiz A1", () => {
    for (const line of CONTINUATIONS) {
      expect(checkA1Reply(line).violations, line).toEqual([]);
      expect(line).not.toMatch(/got it|a bit|go on|makes sense/i);
    }
  });
});
