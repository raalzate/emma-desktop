import { describe, expect, it } from "vitest";
import { DEFAULT_UPDATE_PREFS, describeLastCheck, lastCheckOf, parseUpdatePrefs } from "../update-prefs";

describe("parseUpdatePrefs — lo guardado en disco es entrada externa", () => {
  it("por defecto se busca al arrancar", () => {
    expect(DEFAULT_UPDATE_PREFS).toEqual({ autoCheck: true });
    expect(parseUpdatePrefs(null)).toEqual({ autoCheck: true });
    expect(parseUpdatePrefs("basura")).toEqual({ autoCheck: true });
  });

  it("sólo un false explícito apaga la búsqueda", () => {
    expect(parseUpdatePrefs({ autoCheck: false })).toEqual({ autoCheck: false });
    expect(parseUpdatePrefs({ autoCheck: 0 })).toEqual({ autoCheck: true });
    expect(parseUpdatePrefs({ autoCheck: "no" })).toEqual({ autoCheck: true });
  });

  it("conserva una última comprobación bien formada y descarta la rara", () => {
    const lastCheck = { at: "2026-12-14T10:00:00.000Z", outcome: "available", version: "0.14.0" };
    expect(parseUpdatePrefs({ autoCheck: true, lastCheck })).toEqual({ autoCheck: true, lastCheck });
    expect(parseUpdatePrefs({ lastCheck: { at: 3, outcome: "none" } })).toEqual({ autoCheck: true });
    expect(parseUpdatePrefs({ lastCheck: { at: "x", outcome: "explode" } })).toEqual({ autoCheck: true });
  });
});

describe("lastCheckOf — qué se anota de cada búsqueda terminada", () => {
  const at = "2026-12-14T10:00:00.000Z";

  it("al día, disponible y error", () => {
    expect(lastCheckOf({ state: "none", version: "0.13.6" }, at)).toEqual({ at, outcome: "none" });
    expect(lastCheckOf({ state: "available", version: "0.14.0", action: "auto" }, at)).toEqual({ at, outcome: "available", version: "0.14.0" });
    expect(lastCheckOf({ state: "error" }, at)).toEqual({ at, outcome: "error" });
  });

  it("un estado intermedio no es el resultado de una búsqueda", () => {
    expect(lastCheckOf({ state: "checking" }, at)).toBeNull();
    expect(lastCheckOf({ state: "downloading", percent: 4 }, at)).toBeNull();
  });
});

describe("describeLastCheck — una línea en inglés para Ajustes", () => {
  const format = () => "Dec 14, 10:00";

  it("nunca se buscó", () => {
    expect(describeLastCheck(undefined, format)).toBe("Never checked for updates.");
  });

  it("dice cuándo y con qué resultado", () => {
    expect(describeLastCheck({ at: "2026-12-14T10:00:00.000Z", outcome: "none" }, format)).toBe("Last checked: Dec 14, 10:00 — up to date.");
    expect(describeLastCheck({ at: "2026-12-14T10:00:00.000Z", outcome: "available", version: "0.14.0" }, format)).toBe("Last checked: Dec 14, 10:00 — v0.14.0 available.");
    expect(describeLastCheck({ at: "2026-12-14T10:00:00.000Z", outcome: "error" }, format)).toBe("Last checked: Dec 14, 10:00 — could not check.");
  });

  it("una fecha ilegible se muestra cruda, no «Invalid Date»", () => {
    expect(describeLastCheck({ at: "ayer", outcome: "none" }, format)).toBe("Last checked: ayer — up to date.");
  });
});
