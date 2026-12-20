/**
 * Colas del repaso sin copias viejas (hallazgos del modelo TLA-ts srs-review):
 * al cambiar de modo no reaparece una tarjeta ya respondida, y «vuelve en N
 * días» sale de la tarjeta guardada, no de la copia que estaba en la cola.
 */
import { describe, expect, it } from "vitest";
import { BOX_INTERVALS_DAYS, reviewCard } from "../leitner";
import { daysUntilNextReview } from "../recall-check";
import { countDueByMode, poolForMode } from "../review-mode";
import type { SrsCard } from "../srs-card";

const card = (id: string, overrides: Partial<SrsCard> = {}): SrsCard => ({
  id,
  kind: "sentence-production",
  box: 1,
  lastReviewedDay: 0,
  front: "front",
  back: "back",
  ...overrides,
});

describe("poolForMode", () => {
  const pools = {
    text: [card("p")],
    audio: [card("d", { kind: "audio-recall" })],
    mixed: [card("p"), card("d", { kind: "audio-recall" })],
  };

  it("no vuelve a ofrecer una tarjeta respondida en otro modo de la misma sesión", () => {
    const answered = new Set(["p"]);
    expect(poolForMode(pools, "mixed", answered).map((c) => c.id)).toEqual(["d"]);
  });

  it("sin respuestas devuelve la cola del modo tal cual", () => {
    expect(poolForMode(pools, "mixed", new Set()).map((c) => c.id)).toEqual(["p", "d"]);
  });
});

describe("daysUntilNextReview", () => {
  it("promete el intervalo de la caja en que quedó la tarjeta guardada", () => {
    // Traza del modelo: la cola guardaba la copia en caja 1, pero el repo ya la tenía en caja 2.
    const stored = card("p", { box: 2, lastReviewedDay: 1 });
    const updated = reviewCard(stored, true, 1) as SrsCard;
    expect(updated.box).toBe(3);
    expect(daysUntilNextReview(updated)).toBe(BOX_INTERVALS_DAYS[3]);
  });

  it("tras un fallo promete un día (caja 1)", () => {
    const updated = reviewCard(card("p", { box: 4 }), false, 3) as SrsCard;
    expect(daysUntilNextReview(updated)).toBe(1);
  });
});

describe("countDueByMode con tarjetas respondidas", () => {
  it("el selector descuenta las tarjetas ya respondidas en la sesión", () => {
    // p (texto) y d (audio) vencidas; p ya se respondió: el selector no la promete.
    const cards = [card("p"), card("d", { kind: "audio-recall", audioId: "clip" })];
    const counts = countDueByMode(cards, 1, new Set(["clip"]), new Set(["p"]));
    expect(counts).toEqual({ text: 0, audio: 1, mixed: 1 });
  });

  it("sin respondidas cuenta igual que antes", () => {
    const cards = [card("p"), card("d", { kind: "audio-recall", audioId: "clip" })];
    expect(countDueByMode(cards, 1, new Set(["clip"]))).toEqual({ text: 1, audio: 1, mixed: 2 });
  });
});
