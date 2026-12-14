import { describe, expect, it } from "vitest";
import { isUpdateBusy, parseUpdateStatus, updateNoticeOf } from "../update-status";

describe("parseUpdateStatus — lo que llega por IPC es entrada externa", () => {
  it("acepta cada estado del contrato", () => {
    expect(parseUpdateStatus({ state: "checking" })).toEqual({ state: "checking" });
    expect(parseUpdateStatus({ state: "none", version: "0.2.0" })).toEqual({
      state: "none",
      version: "0.2.0",
    });
    expect(parseUpdateStatus({ state: "available", version: "0.3.0", action: "manual" })).toEqual({
      state: "available",
      version: "0.3.0",
      action: "manual",
    });
    expect(parseUpdateStatus({ state: "downloading", percent: 41 })).toEqual({
      state: "downloading",
      percent: 41,
    });
    expect(parseUpdateStatus({ state: "ready", version: "0.3.0" })).toEqual({
      state: "ready",
      version: "0.3.0",
    });
    expect(parseUpdateStatus({ state: "error" })).toEqual({ state: "error" });
  });

  it("acepta los estados de la instalación desde la app (#392)", () => {
    expect(parseUpdateStatus({ state: "installing", version: "0.14.0" })).toEqual({
      state: "installing",
      version: "0.14.0",
    });
    expect(parseUpdateStatus({ state: "downloaded", version: "0.14.0", path: "/tmp/EMMA.dmg" })).toEqual({
      state: "downloaded",
      version: "0.14.0",
      path: "/tmp/EMMA.dmg",
    });
    expect(parseUpdateStatus({ state: "error", reason: "checksum mismatch" })).toEqual({
      state: "error",
      reason: "checksum mismatch",
    });
  });

  it("un motivo que no es texto se descarta; descargada sin ruta es basura", () => {
    expect(parseUpdateStatus({ state: "error", reason: 42 })).toEqual({ state: "error" });
    expect(parseUpdateStatus({ state: "downloaded", version: "0.14.0" })).toBeNull();
    expect(parseUpdateStatus({ state: "installing" })).toBeNull();
  });

  it("rechaza basura sin lanzar: la UI la ignora", () => {
    for (const v of [null, "checking", {}, { state: "explode" }, { state: "downloading" }]) {
      expect(parseUpdateStatus(v), JSON.stringify(v)).toBeNull();
    }
  });

  it("una acción desconocida degrada a manual (avisar nunca rompe)", () => {
    expect(parseUpdateStatus({ state: "available", version: "0.3.0", action: "warp" })).toEqual({
      state: "available",
      version: "0.3.0",
      action: "manual",
    });
  });
});

describe("updateNoticeOf (#383): qué estado merece un aviso fuera de Ajustes", () => {
  it("avisa con la versión cuando hay una disponible o lista para instalar", () => {
    expect(updateNoticeOf({ state: "available", version: "0.13.2", action: "manual" })).toEqual({ kind: "available", version: "0.13.2" });
    expect(updateNoticeOf({ state: "ready", version: "0.13.2" })).toEqual({ kind: "ready", version: "0.13.2" });
  });

  it("acompaña la descarga y la instalación en curso (#392)", () => {
    expect(updateNoticeOf({ state: "downloading", percent: 40.6 })).toEqual({ kind: "downloading", percent: 41 });
    expect(updateNoticeOf({ state: "installing", version: "0.14.0" })).toEqual({ kind: "installing", version: "0.14.0" });
    expect(updateNoticeOf({ state: "downloaded", version: "0.14.0", path: "/x.dmg" })).toEqual({ kind: "downloaded", version: "0.14.0" });
  });

  it("no avisa sin estado, al día, buscando ni con error", () => {
    expect(updateNoticeOf(null)).toBeNull();
    expect(updateNoticeOf({ state: "none", version: "0.13.1" })).toBeNull();
    expect(updateNoticeOf({ state: "checking" })).toBeNull();
    expect(updateNoticeOf({ state: "error" })).toBeNull();
  });
});

describe("isUpdateBusy (#392): estados en los que pulsar no haría nada útil", () => {
  it("buscando, descargando e instalando", () => {
    expect(isUpdateBusy({ state: "checking" })).toBe(true);
    expect(isUpdateBusy({ state: "downloading", percent: 3 })).toBe(true);
    expect(isUpdateBusy({ state: "installing", version: "0.14.0" })).toBe(true);
    expect(isUpdateBusy({ state: "ready", version: "0.14.0" })).toBe(false);
    expect(isUpdateBusy(null)).toBe(false);
  });
});
