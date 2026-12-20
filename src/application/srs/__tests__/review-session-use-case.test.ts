import { describe, it, expect } from "vitest";
import { startReviewSession, answerCard, addCards } from "../review-session-use-case";
import type { SrsCard } from "@/domain/srs/srs-card";
import type { ISrsRepository } from "@/domain/srs/i-srs-repository";

/** Repositorio fake en memoria para pruebas (sin mockear imports). */
function createFakeRepo(initial: SrsCard[] = []): ISrsRepository {
  let cards = [...initial];
  return {
    async loadCards() {
      return cards;
    },
    async saveCards(next) {
      cards = [...next];
    },
  };
}

const card = (overrides: Partial<SrsCard> = {}): SrsCard => ({
  id: "c1",
  kind: "sentence-production",
  box: 1,
  lastReviewedDay: 0,
  front: "front",
  back: "back",
  ...overrides,
});

describe("startReviewSession", () => {
  it("carga solo las tarjetas vencidas, ordenadas por caja ascendente", async () => {
    const repo = createFakeRepo([
      card({ id: "box3", box: 3, lastReviewedDay: 0 }),
      card({ id: "box1", box: 1, lastReviewedDay: 0 }),
      card({ id: "notDue", box: 5, lastReviewedDay: 0 }),
    ]);

    const result = await startReviewSession({ repo, today: 4 });

    expect(result.map((c) => c.id)).toEqual(["box1", "box3"]);
  });

  it("corta al límite indicado (default 15)", async () => {
    const many = Array.from({ length: 20 }, (_, i) => card({ id: `c${i}`, box: 1, lastReviewedDay: 0 }));
    const repo = createFakeRepo(many);

    const result = await startReviewSession({ repo, today: 10 });
    expect(result).toHaveLength(15);
  });

  it("descarta las reformulaciones ANTES de cortar al límite: no ocupan cupo", async () => {
    // Traza del modelo TLA-ts: con el tope lleno de reformulaciones en caja 1,
    // la tarjeta que sí enseña nunca llegaba a la cola.
    const rephrase = (id: string) =>
      card({ id, front: 'Corrige esta frase: "I finished the issues"', back: "I finished the tasks." });
    const teachable = card({
      id: "teach",
      front: 'Corrige esta frase: "i am working about new features"',
      back: "I am working on new features",
    });
    const repo = createFakeRepo([rephrase("r1"), rephrase("r2"), teachable]);

    const result = await startReviewSession({ repo, today: 1, limit: 2 });
    expect(result.map((c) => c.id)).toEqual(["teach"]);
  });

  it("respeta un límite personalizado", async () => {
    const many = Array.from({ length: 5 }, (_, i) => card({ id: `c${i}`, box: 1, lastReviewedDay: 0 }));
    const repo = createFakeRepo(many);

    const result = await startReviewSession({ repo, today: 10, limit: 2 });
    expect(result).toHaveLength(2);
  });
});

describe("answerCard", () => {
  it("aplica reviewCard y persiste el resultado", async () => {
    const repo = createFakeRepo([card({ id: "c1", box: 1, lastReviewedDay: 0 })]);

    const updated = await answerCard({ repo, cardId: "c1", correct: true, today: 1 });

    expect(updated.box).toBe(2);
    expect(updated.lastReviewedDay).toBe(1);
    const persisted = await repo.loadCards();
    expect(persisted.find((c) => c.id === "c1")?.box).toBe(2);
  });

  it("lanza error si el id no existe", async () => {
    const repo = createFakeRepo([card({ id: "c1" })]);
    await expect(answerCard({ repo, cardId: "missing", correct: true, today: 1 })).rejects.toThrow();
  });
});

describe("addCards", () => {
  it("añade tarjetas nuevas sin duplicar por id", async () => {
    const repo = createFakeRepo([card({ id: "c1" })]);

    const added = await addCards({ repo, cards: [card({ id: "c1" }), card({ id: "c2" })] });

    expect(added).toBe(1);
    const persisted = await repo.loadCards();
    expect(persisted.map((c) => c.id).sort()).toEqual(["c1", "c2"]);
  });
});

describe("startReviewSession con modo (FR-010)", () => {
  const audio = (id: string, box: SrsCard["box"] = 1) =>
    card({ id, kind: "audio-recall", box, audioId: `clip-${id}` });

  const repoMixto = () =>
    createFakeRepo([card({ id: "t1", box: 2 }), audio("a1"), audio("a2", 3)]);

  it("por defecto es modo texto: excluye los dictados", async () => {
    const result = await startReviewSession({ repo: repoMixto(), today: 10 });
    expect(result.map((c) => c.id)).toEqual(["t1"]);
  });

  it("modo audio devuelve solo los dictados", async () => {
    const result = await startReviewSession({ repo: repoMixto(), today: 10, mode: "audio" });
    expect(result.map((c) => c.id)).toEqual(["a1", "a2"]);
  });

  it("modo mixto devuelve todo, caja ascendente", async () => {
    const result = await startReviewSession({ repo: repoMixto(), today: 10, mode: "mixed" });
    expect(result.map((c) => c.id)).toEqual(["a1", "t1", "a2"]);
  });

  it("filtra por modo antes de cortar al límite", async () => {
    const repo = createFakeRepo([audio("a1"), audio("a2"), card({ id: "t1", box: 2 })]);
    const result = await startReviewSession({ repo, today: 10, limit: 1 });
    expect(result.map((c) => c.id)).toEqual(["t1"]);
  });
});

describe("startReviewSession con clips disponibles (hallazgo 11)", () => {
  const audio = (id: string, audioId: string) => card({ id, kind: "audio-recall", audioId });

  it("una tarjeta de audio sin clip entra en la sesión de texto y no en la de audio", async () => {
    const repo = createFakeRepo([audio("viva", "clip-1"), audio("huerfana", "clip-2")]);
    const clipsAvailable = new Set(["clip-1"]);
    const texto = await startReviewSession({ repo, today: 4, mode: "text", clipsAvailable });
    const sonido = await startReviewSession({ repo, today: 4, mode: "audio", clipsAvailable });
    expect(texto.map((c) => c.id)).toEqual(["huerfana"]);
    expect(sonido.map((c) => c.id)).toEqual(["viva"]);
  });
});
