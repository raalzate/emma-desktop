import { describe, it, expect } from "vitest";
import { EvaluateProgressionUseCase } from "../evaluate-progression-use-case";
import type { IProgressionRepository } from "@/domain/progression/i-progression-repository";
import type { ProgressionState } from "@/domain/progression/progression-state";
import type { IProfileLevelRepository } from "@/domain/profile/i-profile-level-repository";
import type { CefrLevel } from "@/domain/cefr/cefr-ladder";

/**
 * Cortes entre escrituras de la promoción (la app se cierra o el IPC falla a
 * mitad). Trazas encontradas por models/level-progression.tla.ts: la siguiente
 * sesión debe terminar la promoción, sin perderla ni duplicarla.
 */

class Corte extends Error {}

/** Almacén compartido entre "arranques" de la app. */
interface Store {
  progression: ProgressionState | null;
  level: CefrLevel;
  archivedUpTo: string[];
}

/** Puerto con corte opcional: la llamada número `failAt` lanza. */
function ports(store: Store, failOn: "profile" | "archive" | null) {
  const repo: IProgressionRepository = {
    async get() {
      return store.progression ? { ...store.progression } : null;
    },
    async upsert(state) {
      store.progression = { ...state };
    },
  };
  const profile: IProfileLevelRepository = {
    async setEnglishLevel(level) {
      if (failOn === "profile") throw new Corte("corte antes del perfil");
      store.level = level;
    },
  };
  const archive = {
    async execute(fromLevel: string) {
      if (failOn === "archive") throw new Corte("corte antes de archivar");
      store.archivedUpTo.push(fromLevel);
      return 0;
    },
  };
  return new EvaluateProgressionUseCase(repo, profile, archive, () => "2026-12-19T10:00:00.000Z");
}

const pass = { turns: 10, errors: 0 };
const fail = { turns: 10, errors: 5 };

describe("EvaluateProgressionUseCase — promoción interrumpida", () => {
  it("un corte antes de escribir el perfil no pierde la promoción: la próxima sesión la completa", async () => {
    const store: Store = { progression: { userId: 1, level: "A1", streak: 2 }, level: "A1", archivedUpTo: [] };
    await expect(ports(store, "profile").execute(1, "A1", pass)).rejects.toBeInstanceOf(Corte);
    expect(store.level).toBe("A1"); // el perfil quedó sin escribir

    const result = await ports(store, null).execute(1, store.level, fail);
    expect(store.level).toBe("A2");
    expect(store.archivedUpTo).toContain("A1");
    expect(result.promoted).toBe(true);
    expect(result.newLevel).toBe("A2");
  });

  it("un corte antes de archivar se repara en la próxima sesión", async () => {
    const store: Store = { progression: { userId: 1, level: "A1", streak: 2 }, level: "A1", archivedUpTo: [] };
    await expect(ports(store, "archive").execute(1, "A1", pass)).rejects.toBeInstanceOf(Corte);
    expect(store.level).toBe("A2");

    await ports(store, null).execute(1, store.level, pass);
    expect(store.archivedUpTo).toEqual(["A1"]);
  });

  it("en el tope (B2 → C1) el archivado pendiente también se repara", async () => {
    const store: Store = { progression: { userId: 1, level: "B2", streak: 2 }, level: "B2", archivedUpTo: [] };
    // B2: turns 10, errors 1 => 0.1 aprueba.
    await expect(ports(store, "archive").execute(1, "B2", { turns: 10, errors: 1 })).rejects.toBeInstanceOf(Corte);
    expect(store.level).toBe("C1");

    await ports(store, null).execute(1, "C1", fail);
    expect(store.archivedUpTo).toEqual(["B2"]);
  });

  it("tras un corte nunca promueve dos veces con una sola sesión aprobada", async () => {
    const store: Store = { progression: { userId: 1, level: "A1", streak: 2 }, level: "A1", archivedUpTo: [] };
    await expect(ports(store, "archive").execute(1, "A1", pass)).rejects.toBeInstanceOf(Corte);

    const result = await ports(store, null).execute(1, store.level, pass);
    expect(store.level).toBe("A2");
    expect(result.newLevel).toBe("A2");
    expect(store.progression?.streak).toBe(1);
  });

  it("con la promoción completa no queda nada pendiente en el estado guardado", async () => {
    const store: Store = { progression: { userId: 1, level: "A1", streak: 2 }, level: "A1", archivedUpTo: [] };
    await ports(store, null).execute(1, "A1", pass);
    expect(store.progression).toEqual({ userId: 1, level: "A2", streak: 0 });
  });

  it("un pendingFrom corrupto del almacén se descarta sin promover (Artículo 4)", async () => {
    for (const corrupt of ["Z9", "B2", 42, null]) {
      const progression = { userId: 1, level: "A2", streak: 1, pendingFrom: corrupt } as unknown as ProgressionState;
      const store: Store = { progression, level: "A1", archivedUpTo: [] };
      const result = await ports(store, null).execute(1, "A1", fail);
      expect(store.level).toBe("A1");
      expect(store.archivedUpTo).toEqual([]);
      expect(result.promoted).toBe(false);
      expect(store.progression?.pendingFrom).toBeUndefined();
    }
  });

  it("recover completa al arrancar una promoción pendiente, sin evaluar ninguna sesión", async () => {
    const store: Store = { progression: { userId: 1, level: "A1", streak: 2 }, level: "A1", archivedUpTo: [] };
    await expect(ports(store, "profile").execute(1, "A1", pass)).rejects.toBeInstanceOf(Corte);

    expect(await ports(store, null).recover(1)).toBe(true);
    expect(store.level).toBe("A2");
    expect(store.archivedUpTo).toEqual(["A1"]);
    expect(store.progression).toEqual({ userId: 1, level: "A2", streak: 0 });
  });

  it("recover sin nada pendiente no escribe nada", async () => {
    const store: Store = { progression: { userId: 1, level: "A1", streak: 2 }, level: "A1", archivedUpTo: [] };
    expect(await ports(store, null).recover(1)).toBe(false);
    expect(store.level).toBe("A1");
    expect(store.progression).toEqual({ userId: 1, level: "A1", streak: 2 });
  });
});
