import { describe, expect, it } from "vitest";
import { canStartCheck, canStartDownload, shouldRunStartupCheck } from "../update-guards";

describe("canStartCheck — una búsqueda no pisa un trabajo en curso", () => {
  it("busca solo en reposo", () => {
    expect(canStartCheck("idle")).toBe(true);
  });

  it("no busca mientras se descarga", () => {
    expect(canStartCheck("downloading")).toBe(false);
  });

  it("no busca mientras se recambia la app (el .dmg ya bajó)", () => {
    expect(canStartCheck("installing")).toBe(false);
  });
});

describe("canStartDownload — nunca dos descargas o recambios a la vez", () => {
  it("descarga solo en reposo", () => {
    expect(canStartDownload("idle")).toBe(true);
    expect(canStartDownload("downloading")).toBe(false);
    expect(canStartDownload("installing")).toBe(false);
  });
});

describe("shouldRunStartupCheck — la preferencia se lee cuando el timer dispara", () => {
  it("corre empaquetado y con «buscar al abrir» encendido", () => {
    expect(shouldRunStartupCheck({ packaged: true, autoCheck: true })).toBe(true);
  });

  it("no corre si el aprendiz la apagó", () => {
    expect(shouldRunStartupCheck({ packaged: true, autoCheck: false })).toBe(false);
  });

  it("no corre en desarrollo", () => {
    expect(shouldRunStartupCheck({ packaged: false, autoCheck: true })).toBe(false);
  });
});
