/**
 * #396: qué parte de las conversaciones sale del equipo según los ajustes de
 * IA. De acá sale lo que afirma el sello de privacidad de la barra lateral.
 */
import { describe, expect, it } from "vitest";
import { cloudScopeOf, DEFAULT_AI_SETTINGS } from "@/lib/ai/remote-settings";

describe("cloudScopeOf", () => {
  it("modo local sin respuestas en la nube: nada sale", () => {
    expect(cloudScopeOf(DEFAULT_AI_SETTINGS)).toBe("none");
  });

  it("modo remoto: todo sale, marque lo que marque la casilla", () => {
    expect(cloudScopeOf({ ...DEFAULT_AI_SETTINGS, mode: "remote" })).toBe("all");
    expect(cloudScopeOf({ ...DEFAULT_AI_SETTINGS, mode: "remote", replyInCloud: true })).toBe("all");
  });

  it("híbrido o respuestas en la nube: sale una parte", () => {
    expect(cloudScopeOf({ ...DEFAULT_AI_SETTINGS, mode: "hybrid" })).toBe("some");
    expect(cloudScopeOf({ ...DEFAULT_AI_SETTINGS, mode: "local", replyInCloud: true })).toBe("some");
  });
});
