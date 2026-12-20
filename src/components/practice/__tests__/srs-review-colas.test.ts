/**
 * Cableado del repaso contra copias viejas (modelo TLA-ts srs-review): cambiar
 * de modo arma la cola sin las tarjetas ya respondidas, y la promesa de fecha
 * sale de la tarjeta que devolvió answerCard.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = fs.readFileSync(path.join(process.cwd(), "src/components/practice/srs-review.tsx"), "utf8");

describe("srs-review: colas frescas", () => {
  it("al cambiar de modo usa poolForMode con las tarjetas respondidas en la sesión", () => {
    expect(src).toMatch(/function changeMode[\s\S]*poolForMode\(/);
    expect(src).toContain("answeredIds");
  });

  it("promete la fecha con la tarjeta guardada, no con la copia de la cola", () => {
    expect(src).toMatch(/const updated = await answerCard\(/);
    expect(src).toContain("daysUntilNextReview(updated)");
    expect(src).not.toContain("nextReviewInDays(current");
  });

  it("el selector cuenta con las tarjetas respondidas descontadas", () => {
    expect(src).toMatch(/countDueByMode\([^)]*answeredIds\)/);
  });

  it("el filtro de reformulaciones vive en el caso de uso, antes del tope", () => {
    expect(src).not.toContain(".filter(isTeachableCard)");
  });
});
