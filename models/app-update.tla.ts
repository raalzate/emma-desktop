/**
 * Modelo TLA-ts de la actualización desde la app (main/services/auto-update.ts).
 *
 * Cada acción es un tramo atómico del main entre `await`s o un evento de
 * electron-updater/descarga; así el verificador cruza la búsqueda de arranque
 * (timer de 15 s, sin freno de UI), los clics del usuario (con el freno de la
 * tarjeta de Ajustes: `isUpdateBusy`) y el progreso de la descarga/instalación.
 * Las decisiones (qué ofrecer, cómo instalar, qué es "ocupado") son las del
 * dominio, importadas sin copiar.
 *
 * Fuera del modelo: sha512, hdiutil/ditto por separado (un tramo), contenido
 * del feed más allá de la versión, el modo dev (sin empaquetar) y la ventana
 * que se monta tarde (lastUpdateStatus).
 */
import { resolveInstallMethod, resolveUpdateAction } from "../src/domain/updates/update-policy";
import { isUpdateBusy, type UpdateStatus } from "../src/domain/updates/update-status";
import {
  canStartCheck,
  canStartDownload,
  shouldRunStartupCheck,
  type UpdateWork,
} from "../src/domain/updates/update-guards";

const CURRENT = "1.0.0";

/** Plataforma del equipo: Windows usa electron-updater; macOS sin firma, el recambio del bundle. */
let platform!: "win32" | "darwin";
/** Preferencia de buscar al abrir al arrancar (scheduleStartupCheck la lee al programar y al disparar). */
let autoCheckAtLaunch!: boolean;
/** Lo que el usuario eligió después en Ajustes; null = no la tocó. */
let autoCheckChanged: boolean | null = null;

let lastStatus: UpdateStatus | null = null;
/** Trabajo en curso del main (`work`): descargar o recambiar la app. */
let work: UpdateWork = "idle";
let startupFired = false;
let startupFiredWithPrefOff = false;
/**
 * Hay una búsqueda en curso. electron-updater 6.x reutiliza la promesa en curso
 * (AppUpdater.checkForUpdatesPromise): dos llamadas comparten UN resultado.
 */
let checkPending = false;
/** Trabajo real en curso: descargas del updater, del .dmg y recambios del bundle. */
let updaterDownloads = 0;
let dmgDownloads = 0;
let bundleSwaps = 0;
/** Hubo una descarga completa y verificada. */
let downloadCompleted = false;
let quitToInstall = false;

const method = () => resolveInstallMethod({ platform, signed: false });

const broadcast = (status: UpdateStatus) => {
  lastStatus = status;
};

/** checkForUpdates, tramo síncrono hasta el `await autoUpdater.checkForUpdates()`. */
const beginCheck = () => {
  if (!canStartCheck(work)) return;
  broadcast({ state: "checking" });
  checkPending = true;
};

const autoCheck = () => (autoCheckChanged === null ? autoCheckAtLaunch : autoCheckChanged);

/** El timer de 15 s del arranque: no pasa por la UI; relee la preferencia al disparar. */
export const startupTimerFires = () => {
  if (quitToInstall || startupFired || !shouldRunStartupCheck({ packaged: true, autoCheck: autoCheckAtLaunch })) return;
  startupFired = true;
  if (!shouldRunStartupCheck({ packaged: true, autoCheck: autoCheck() })) return;
  if (!autoCheck()) startupFiredWithPrefOff = true;
  beginCheck();
};

/** Ajustes → toggle «buscar al abrir» (setAutoCheck). */
export const userTogglesAutoCheck = (value: boolean) => {
  if (quitToInstall || autoCheck() === value) return;
  autoCheckChanged = value;
};

/** Ajustes → «Check for updates»: el botón se apaga con isUpdateBusy. */
export const userClicksCheck = () => {
  if (quitToInstall || isUpdateBusy(lastStatus)) return;
  beginCheck();
};

/**
 * Resuelve el `await` de la búsqueda: feed con versión igual, nueva, o error.
 * @fair
 */
export const checkResolves = (outcome: "same" | "newer" | "error") => {
  if (!checkPending) return;
  checkPending = false;
  if (outcome === "error") return broadcast({ state: "error", reason: "network" });
  const latest = outcome === "newer" ? "1.1.0" : CURRENT;
  const action = resolveUpdateAction({ current: CURRENT, latest, platform, signed: false });
  if (action === "none") return broadcast({ state: "none", version: CURRENT });
  broadcast({ state: "available", version: latest, action });
};

/** «Update»: solo visible con `available` + `auto`. downloadUpdate hasta su primer `await`. */
export const userClicksUpdate = () => {
  if (quitToInstall) return;
  if (lastStatus === null || lastStatus.state !== "available" || lastStatus.action !== "auto") return;
  if (!canStartDownload(work)) return;
  if (method() === "manual") return;
  work = "downloading";
  broadcast({ state: "downloading", percent: 0 });
  if (method() === "updater") updaterDownloads = updaterDownloads + 1;
  else dmgDownloads = dmgDownloads + 1;
};

/**
 * electron-updater: evento `update-downloaded`; quitAndInstall arranca o lanza.
 * @fair
 */
export const updaterDownloaded = (restartWorks: boolean) => {
  if (updaterDownloads === 0) return;
  updaterDownloads = updaterDownloads - 1;
  work = "installing";
  downloadCompleted = true;
  broadcast({ state: "installing", version: "1.1.0" });
  if (restartWorks) quitToInstall = true;
  else {
    work = "idle";
    broadcast({ state: "ready", version: "1.1.0" });
  }
};

/** electron-updater: evento `error` / catch de downloadUpdate. */
export const updaterFails = () => {
  if (updaterDownloads === 0) return;
  updaterDownloads = updaterDownloads - 1;
  work = "idle";
  broadcast({ state: "error", reason: "download" });
};

/**
 * macOS: termina `downloadVerified`; si bien, installDmg hasta su primer `await`.
 * @fair
 */
export const dmgDownloadEnds = (ok: boolean) => {
  if (dmgDownloads === 0) return;
  dmgDownloads = dmgDownloads - 1;
  if (!ok) {
    work = "idle";
    return broadcast({ state: "error", reason: "download" });
  }
  // El recambio sigue siendo trabajo en curso hasta cerrar o dejar el .dmg.
  work = "installing";
  downloadCompleted = true;
  broadcast({ state: "installing", version: "1.1.0" });
  bundleSwaps = bundleSwaps + 1;
};

/**
 * macOS: hdiutil + ditto + script; bien ⇒ app.quit, mal ⇒ el .dmg queda en Descargas.
 * @fair
 */
export const bundleSwapEnds = (ok: boolean) => {
  if (bundleSwaps === 0) return;
  bundleSwaps = bundleSwaps - 1;
  if (ok) quitToInstall = true;
  else {
    work = "idle";
    broadcast({ state: "downloaded", version: "1.1.0", path: "/Downloads/EMMA.dmg" });
  }
};

/** «Restart»: solo con `ready` (installUpdate tiene la misma guarda). */
export const userClicksRestart = () => {
  if (quitToInstall || lastStatus === null || lastStatus.state !== "ready") return;
  quitToInstall = true;
};

const inFlight = () => updaterDownloads + dmgDownloads + bundleSwaps;

/** Nunca dos descargas o recambios a la vez. */
export const oneUpdateAtATime = () => inFlight() <= 1;

/** No se instala ni se ofrece reiniciar sin una descarga completa. */
export const installOnlyAfterDownload = () => {
  const s = lastStatus?.state;
  const installish = s === "installing" || s === "ready" || s === "downloaded" || quitToInstall;
  return !installish || downloadCompleted;
};

/** Mientras se descarga o se instala, la UI lo muestra ocupado (botones apagados). */
export const busyWhileWorking = () => inFlight() === 0 || isUpdateBusy(lastStatus);

/** La búsqueda de arranque no corre si «buscar al abrir» está apagado. */
export const startupRespectsPrefs = () => !startupFiredWithPrefOff;

const notChecking = () => lastStatus === null || lastStatus.state !== "checking" || quitToInstall;

/**
 * Si la red responde, «Checking…» siempre termina.
 * @leadsTo notChecking
 */
export const isChecking = () => lastStatus !== null && lastStatus.state === "checking";
