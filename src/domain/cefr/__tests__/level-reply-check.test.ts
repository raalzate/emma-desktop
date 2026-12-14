import { describe, it, expect } from "vitest";
import { styleRetryNudge } from "../level-reply-check";

// #405: el verificador por nivel sólo medía. Ahora el turno lo usa para pedir
// UNA segunda versión cuando la respuesta no cabe en el nivel.
describe("styleRetryNudge — cuándo vale la pena pedir otra versión", () => {
  it("una respuesta que cumple no pide reintento", () => {
    expect(styleRetryNudge("A1", "Hi Raul. What do you do today?")).toBeNull();
  });

  it("A1 con dos preguntas pide una sola", () => {
    const nudge = styleRetryNudge("A1", "What do you do? Where do you work?");
    expect(nudge).toMatch(/only ONE question/i);
    expect(nudge).toMatch(/A1/);
  });

  it("A1 con una expresión por encima del nivel pide palabras llanas y la nombra", () => {
    const nudge = styleRetryNudge("A1", "Serverless is huge right now.");
    expect(nudge).toMatch(/plain, literal words/i);
    expect(nudge).toMatch(/'huge'/);
  });

  it("B1 con una oración larga pide oraciones más cortas", () => {
    const long = `I think ${Array.from({ length: 26 }, () => "very").join(" ")} good.`;
    expect(styleRetryNudge("B1", long)).toMatch(/shorter sentences/i);
  });

  it("lo mismo pasa en A1 y no en B2: el nivel decide", () => {
    const reply = "Got it. That was a tricky one.";
    expect(styleRetryNudge("A1", reply)).not.toBeNull();
    expect(styleRetryNudge("B2", reply)).toBeNull();
  });

  it("no reintenta por lo que ya cuidan otros guardias (idioma, identidad)", () => {
    expect(styleRetryNudge("A2", "Claro, podemos hablar en español hoy.")).toBeNull();
  });

  it("un nivel desconocido no pide nada", () => {
    expect(styleRetryNudge("??", "What? Why? How?")).toBeNull();
  });
});
