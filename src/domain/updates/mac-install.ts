/**
 * Instalación en macOS sin firma real (#392, dominio puro).
 *
 * Squirrel.Mac exige firma y notarización, y los binarios de EMMA llevan firma
 * ad-hoc. El recambio se hace a mano: bajar el `.dmg` del release, montarlo,
 * copiar la `.app` al lado de la instalada y, cuando la app cierre, cambiar
 * una por otra y volver a abrirla. Acá vive lo que DECIDE (qué artefacto, de
 * dónde, qué rutas, qué script); el main sólo ejecuta.
 */

import { isValidVersion } from "./update-policy";

/** Único origen aceptado para un instalador: el release público de EMMA. */
const RELEASE_DOWNLOAD_BASE = "https://github.com/raalzate/emma-desktop/releases/download";

/** Nombre de artefacto tal como lo produce el build: sin rutas ni esquemas. */
const DMG_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.dmg$/;

/** Una entrada de `files` en el feed del release (`latest-mac.yml`). */
export interface FeedFile {
  url: string;
  sha512: string;
  size: number;
}

function isFeedFile(value: unknown): value is FeedFile {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.url === "string" &&
    DMG_NAME.test(v.url) &&
    typeof v.sha512 === "string" &&
    v.sha512.length > 0 &&
    typeof v.size === "number" &&
    Number.isFinite(v.size)
  );
}

/**
 * El `.dmg` de ESTA arquitectura. El build nombra el arm64 con el sufijo y el
 * x64 sin marca; si la arquitectura no tiene build no se inventa otra. Lo que
 * llega del feed es entrada externa: entradas malformadas se descartan.
 */
export function pickMacInstaller(files: unknown, arch: string): FeedFile | undefined {
  if (!Array.isArray(files)) return undefined;
  const dmgs = files.filter(isFeedFile);
  return arch === "arm64"
    ? dmgs.find((f) => /arm64/i.test(f.url))
    : dmgs.find((f) => !/arm64/i.test(f.url));
}

/** URL https del artefacto en el release de esa versión; `undefined` si algo no cuadra. */
export function releaseAssetUrl(version: string, fileName: string): string | undefined {
  if (!isValidVersion(version) || !DMG_NAME.test(fileName)) return undefined;
  return `${RELEASE_DOWNLOAD_BASE}/v${version}/${fileName}`;
}

/**
 * La `.app` instalada a partir del ejecutable en marcha
 * (`…/X.app/Contents/MacOS/X` → `…/X.app`). `undefined` fuera de un bundle
 * (desarrollo): ahí no hay nada que recambiar.
 */
export function macBundlePath(executable: string): string | undefined {
  const parts = (executable ?? "").split("/");
  if (parts.length < 4) return undefined;
  const [bundle, contents, macos] = parts.slice(-4, -1);
  if (!/\.app$/i.test(bundle) || contents !== "Contents" || macos !== "MacOS") return undefined;
  return parts.slice(0, -3).join("/");
}

/** La `.app` dentro del volumen montado: hay una sola, o no se adivina. */
export function pickAppBundle(names: readonly string[]): string | undefined {
  const apps = names.filter((n) => /\.app$/i.test(n));
  return apps.length === 1 ? apps[0] : undefined;
}

/** Una ruta entre comillas simples para `sh`: lo único especial es la propia comilla. */
export const shQuote = (path: string): string => `'${path.replace(/'/g, `'\\''`)}'`;

/** Espera máxima a que la app cierre: 60 s en pasos de 0,2 s. */
const MAX_WAIT_STEPS = 300;

/**
 * Script `sh` que termina la instalación DESPUÉS de que la app cierre.
 *
 * Corre desprendido y espera a que el PID muera: recambiar el bundle con la
 * app corriendo la deja sin recursos que aún no cargó. La versión vieja se
 * aparta en vez de borrarse: si la nueva no entra, vuelve a su lugar. Pase lo
 * que pase, al final se abre lo que haya quedado instalado: la persona nunca
 * se queda sin app. Si el recambio no se pudo (macOS puede negarle a un
 * proceso tocar un bundle), se abre el instalador para terminar a mano; si se
 * pudo, el instalador ya no hace falta y se borra de Descargas.
 */
export function macSwapScript(opts: { pid: number; target: string; fresh: string; installer: string }): string {
  if (!Number.isInteger(opts.pid) || opts.pid <= 0) throw new Error("Invalid PID for the bundle swap.");
  const target = shQuote(opts.target);
  const fresh = shQuote(opts.fresh);
  const old = shQuote(`${opts.target}.old`);
  const installer = shQuote(opts.installer);
  return [
    "#!/bin/sh",
    "n=0",
    `while kill -0 ${opts.pid} 2>/dev/null; do`,
    `  n=$((n+1)); if [ "$n" -gt ${MAX_WAIT_STEPS} ]; then rm -rf ${fresh}; exit 1; fi`,
    "  sleep 0.2",
    "done",
    `rm -rf ${old}`,
    `if mv ${target} ${old}; then`,
    `  if mv ${fresh} ${target}; then rm -rf ${old}; rm -f ${installer}`,
    `  else mv ${old} ${target}; rm -rf ${fresh}; open ${installer}; fi`,
    `else rm -rf ${fresh}; open ${installer}; fi`,
    `open ${target}`,
  ].join("\n");
}
