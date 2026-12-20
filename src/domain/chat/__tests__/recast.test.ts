/**
 * Recast: la persona devuelve la forma correcta dentro de su propia respuesta,
 * en personaje y sin señalar el error.
 *
 * El "why": la corrección silenciosa llega al final de la sesión, media hora
 * después de producir el error. La práctica deliberada exige feedback inmediato
 * (Ericsson) y en conversación el vehículo canónico es la reformulación natural
 * (recast, Long) — corrige sin romper la inmersión ni cambiar de idioma.
 */

import { describe, expect, it } from "vitest";
import { buildRecastCue, recastForTurn } from "@/domain/chat/recast";
import type { SilentError } from "@/domain/chat/silent-error";

function error(original: string, corrected: string): SilentError {
  return { label: "grammar", original, corrected };
}

describe("buildRecastCue", () => {
  it("pide tejer la forma corregida en la respuesta, sin mencionar gramática", () => {
    const cue = buildRecastCue([error("i am working in the testing", "I'm working on the testing")]);
    expect(cue).toContain("I'm working on the testing");
    expect(cue.toLowerCase()).toContain("never mention");
    expect(cue.toLowerCase()).toContain("in character");
  });

  it("usa la corrección más reciente cuando hay varias", () => {
    const cue = buildRecastCue([
      error("i have 30 years", "I'm 30 years old"),
      error("i need access to api key", "I need access to the API key"),
    ]);
    expect(cue).toContain("I need access to the API key");
    expect(cue).not.toContain("I'm 30 years old");
  });

  it("no produce directiva si no hay errores", () => {
    expect(buildRecastCue([])).toBe("");
  });

  it("descarta correcciones que no aportan cambio", () => {
    expect(buildRecastCue([error("I need access", "I need access")])).toBe("");
    expect(buildRecastCue([error("I need access", "  ")])).toBe("");
  });

  it("ignora las meta-notas del corrector y usa la corrección real anterior", () => {
    const cue = buildRecastCue([
      error("i fixed the bug", "I fixed the bug yesterday"),
      error("all good", "no correction needed"),
    ]);
    expect(cue).toContain("I fixed the bug yesterday");
  });
});

describe("recast diferido (T9 de #323)", () => {
  it("con deferred la directiva habla de su línea ANTERIOR, no de la última", async () => {
    const { buildRecastCue } = await import("../recast");
    const cue = buildRecastCue(
      [{ label: "word_form", original: "Yesterday I finish the login.", corrected: "Yesterday I finished the login.", turn: 1 }],
      { deferred: true },
    );
    expect(cue).toMatch(/previous line/);
    expect(cue).not.toMatch(/their last line/);
    expect(cue).toContain("Yesterday I finished the login.");
  });
});

/**
 * El recast diferido dice «their previous line»: sólo vale la corrección del
 * turno inmediatamente anterior. Si la gramática de un turno termina tarde
 * (después de que el turno siguiente ya arrancó), esa corrección es de hace dos
 * turnos y no se usa (hallazgo de models/chat-turn.tla.ts).
 */
describe("recastForTurn", () => {
  const e = error("i go yesterday", "I went yesterday");

  it("usa la corrección del turno anterior", () => {
    expect(recastForTurn({ turn: 2, errors: [e] }, 3)).toEqual([e]);
  });

  it("descarta la corrección de hace dos turnos", () => {
    expect(recastForTurn({ turn: 1, errors: [e] }, 3)).toEqual([]);
  });

  it("sin corrección pendiente no hay recast", () => {
    expect(recastForTurn(null, 3)).toEqual([]);
  });
});
