import { describe, expect, it } from "vitest";
import {
  macBundlePath,
  macSwapScript,
  pickAppBundle,
  pickMacInstaller,
  releaseAssetUrl,
  shQuote,
} from "../mac-install";

const FILES = [
  { url: "EMMA-0.14.0-arm64.dmg", sha512: "AAA=", size: 10 },
  { url: "EMMA-0.14.0.dmg", sha512: "BBB=", size: 11 },
  { url: "EMMA-0.14.0-arm64.dmg.blockmap", sha512: "CCC=", size: 1 },
  { url: "EMMA-0.14.0-arm64-mac.zip", sha512: "DDD=", size: 9 },
];

describe("pickMacInstaller — el .dmg de ESTA arquitectura dentro del feed", () => {
  it("arm64 toma el que lleva el sufijo; x64 el que no", () => {
    expect(pickMacInstaller(FILES, "arm64")?.url).toBe("EMMA-0.14.0-arm64.dmg");
    expect(pickMacInstaller(FILES, "x64")?.url).toBe("EMMA-0.14.0.dmg");
  });

  it("nunca elige un blockmap ni un zip", () => {
    expect(pickMacInstaller([FILES[2], FILES[3]], "arm64")).toBeUndefined();
  });

  it("sin build de la arquitectura no inventa otra: un arm64 no sirve en Intel", () => {
    expect(pickMacInstaller([FILES[0]], "x64")).toBeUndefined();
  });

  it("lo que llega del feed es entrada externa: descarta entradas malformadas", () => {
    const raw = [null, { url: 3 }, { url: "EMMA-0.14.0-arm64.dmg" }, { url: "../x.dmg", sha512: "A", size: 1 }];
    expect(pickMacInstaller(raw, "arm64")).toBeUndefined();
    expect(pickMacInstaller("nope", "arm64")).toBeUndefined();
  });
});

describe("releaseAssetUrl — la descarga sólo sale del release de EMMA", () => {
  it("arma la URL https del artefacto de esa versión", () => {
    expect(releaseAssetUrl("0.14.0", "EMMA-0.14.0-arm64.dmg")).toBe(
      "https://github.com/raalzate/emma-desktop/releases/download/v0.14.0/EMMA-0.14.0-arm64.dmg",
    );
  });

  it("versión o nombre raros no producen URL", () => {
    expect(releaseAssetUrl("banana", "EMMA.dmg")).toBeUndefined();
    expect(releaseAssetUrl("0.14.0", "../../evil.dmg")).toBeUndefined();
    expect(releaseAssetUrl("0.14.0", "https://evil.test/x.dmg")).toBeUndefined();
    expect(releaseAssetUrl("0.14.0", "EMMA.exe")).toBeUndefined();
  });
});

describe("macBundlePath — la .app instalada a partir del ejecutable", () => {
  it("…/X.app/Contents/MacOS/X → …/X.app", () => {
    expect(macBundlePath("/Applications/EMMA.app/Contents/MacOS/EMMA")).toBe("/Applications/EMMA.app");
    expect(macBundlePath("/Users/a b/Apps/EMMA.app/Contents/MacOS/EMMA")).toBe("/Users/a b/Apps/EMMA.app");
  });

  it("fuera de un bundle no hay qué recambiar", () => {
    expect(macBundlePath("/repo/node_modules/electron/dist/electron")).toBeUndefined();
    expect(macBundlePath("")).toBeUndefined();
  });
});

describe("pickAppBundle — la única .app dentro del .dmg montado", () => {
  it("devuelve la .app cuando hay exactamente una", () => {
    expect(pickAppBundle(["Applications", "EMMA.app", ".background"])).toBe("EMMA.app");
  });

  it("ninguna o varias: no se adivina", () => {
    expect(pickAppBundle(["Applications"])).toBeUndefined();
    expect(pickAppBundle(["A.app", "B.app"])).toBeUndefined();
  });
});

describe("shQuote", () => {
  it("encierra en comillas simples y escapa la comilla", () => {
    expect(shQuote("/Apps/EMMA.app")).toBe("'/Apps/EMMA.app'");
    expect(shQuote("/a'b/$(rm -rf ~)")).toBe("'/a'\\''b/$(rm -rf ~)'");
  });
});

describe("macSwapScript — termina la instalación cuando la app ya cerró", () => {
  const paths = { target: "/Applications/EMMA.app", fresh: "/Applications/EMMA.app.new", installer: "/Users/a/Downloads/EMMA.dmg" };
  const script = macSwapScript({ pid: 4242, ...paths });
  const lines = script.split("\n");

  it("espera a que el proceso muera antes de tocar el bundle", () => {
    expect(lines[0]).toBe("#!/bin/sh");
    const wait = lines.findIndex((l) => l.includes("kill -0 4242"));
    const move = lines.findIndex((l) => l.includes("mv "));
    expect(wait).toBeGreaterThan(0);
    expect(move).toBeGreaterThan(wait);
  });

  it("aparta la versión vieja y la restaura si la nueva no entra", () => {
    expect(script).toContain("mv '/Applications/EMMA.app' '/Applications/EMMA.app.old'");
    expect(script).toContain("mv '/Applications/EMMA.app.new' '/Applications/EMMA.app'");
    expect(script).toContain("mv '/Applications/EMMA.app.old' '/Applications/EMMA.app'");
  });

  it("abre la app al final, haya entrado la nueva o no", () => {
    expect(lines[lines.length - 1]).toBe("open '/Applications/EMMA.app'");
  });

  it("si la app nunca cierra, se rinde y limpia la copia nueva", () => {
    expect(script).toMatch(/rm -rf '\/Applications\/EMMA\.app\.new'; exit 1/);
  });

  it("un PID inválido lanza: no se arma un script que espere a cualquiera", () => {
    for (const pid of [0, -1, 1.5, Number.NaN]) {
      expect(() => macSwapScript({ pid, ...paths })).toThrow();
    }
  });

  it("las rutas con comillas no rompen el script", () => {
    const s = macSwapScript({ pid: 1, target: "/it's/EMMA.app", fresh: "/it's/EMMA.app.new", installer: "/it's/EMMA.dmg" });
    expect(s).toContain("'/it'\\''s/EMMA.app'");
  });
});
