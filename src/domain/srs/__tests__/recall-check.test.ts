import { describe, it, expect } from "vitest";
import { checkRecall, nextReviewInDays, summarizeReview, isTypedRecall } from "../recall-check";
import type { SrsCard } from "../srs-card";

const card: SrsCard = {
  id: "c1",
  kind: "sentence-production",
  box: 2,
  lastReviewedDay: 0,
  front: 'Corrige esta frase: "I go yesterday"',
  back: "I went yesterday.",
};

describe("checkRecall", () => {
  it("acepta la respuesta normalizada (mayúsculas, puntuación)", () => {
    expect(checkRecall(card, "i went yesterday")).toBe("correct");
  });
  it("marca casi cuando difiere por un tipeo", () => {
    expect(checkRecall(card, "I wnet yesterday")).toBe("near");
  });
  it("marca mal cuando es otra frase", () => {
    expect(checkRecall(card, "I go yesterday")).toBe("wrong");
  });
  it("otra palabra entera no es «casi» aunque la frase se parezca: issues ≠ tasks", () => {
    const tasks = { ...card, front: 'Corrige esta frase: "I finished the issues"', back: "I finished the tasks." };
    expect(checkRecall(tasks, "I finished the issues.")).toBe("wrong");
  });
  it("acepta escribir sólo las palabras que faltan en los huecos", () => {
    expect(checkRecall(card, "went")).toBe("correct");
    expect(checkRecall(card, "wnet")).toBe("near");
    expect(checkRecall(card, "go")).toBe("wrong");
  });
});

describe("isTypedRecall", () => {
  it("las tarjetas de producción y cloze se escriben; las de sonido se autoevalúan", () => {
    expect(isTypedRecall("sentence-production")).toBe(true);
    expect(isTypedRecall("chunk-cloze")).toBe(true);
    expect(isTypedRecall("minimal-pair")).toBe(false);
    expect(isTypedRecall("word-stress")).toBe(false);
  });
});

describe("nextReviewInDays", () => {
  it("acertar en caja 2 lleva a caja 3: 4 días", () => {
    expect(nextReviewInDays(card, true)).toBe(4);
  });
  it("fallar vuelve a caja 1: mañana", () => {
    expect(nextReviewInDays(card, false)).toBe(1);
  });
  it("en caja 5 acertar se queda en 16 días", () => {
    expect(nextReviewInDays({ ...card, box: 5 }, true)).toBe(16);
  });
});

describe("summarizeReview", () => {
  it("cuenta aciertos, ascensos y reinicios con mensaje", () => {
    const summary = summarizeReview([
      { cardId: "a", correct: true, fromBox: 1 },
      { cardId: "b", correct: false, fromBox: 3 },
      { cardId: "c", correct: true, fromBox: 5 },
    ]);
    expect(summary).toMatchObject({ reviewed: 3, correct: 2, promoted: 1, reset: 1, mastered: 1 });
    expect(summary.messageEs.length).toBeGreaterThan(0);
  });
});

describe("checkRecall: dictado de oído (audio-recall)", () => {
  const dictado = (back: string) => ({ kind: "audio-recall" as const, front: "Listen and type what you hear.", back });

  it("no exige puntuación interna ni rayas", () => {
    const card = dictado("Daily Standup — Quiet sprint morning.");
    expect(checkRecall(card, "daily standup quiet sprint morning")).toBe("correct");
  });

  it("no exige tildes ni comas", () => {
    const card = dictado("You're talking with Sofía Torres, your Scrum Master.");
    expect(checkRecall(card, "You are talking with Sofia Torres your Scrum Master")).toBe("correct");
  });

  it("la contracción y su forma expandida suenan igual (en ambos sentidos)", () => {
    expect(checkRecall(dictado("I do not know"), "I don't know")).toBe("correct");
    expect(checkRecall(dictado("I'm ready, we'll go"), "I am ready we will go")).toBe("correct");
    expect(checkRecall(dictado("I can't go"), "I cannot go")).toBe("correct");
  });

  it("una palabra distinta sigue siendo incorrecta", () => {
    expect(checkRecall(dictado("Quiet sprint morning"), "loud sprint morning")).toBe("wrong");
  });

  it("otros tipos de tarjeta NO se vuelven permisivos", () => {
    const card = { kind: "collocation" as const, front: "f", back: "You're ready." };
    expect(checkRecall(card, "you are ready")).not.toBe("correct");
  });
});
