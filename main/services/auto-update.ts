/**
 * Actualización desde la app (spec #137, #392). El main sólo EJECUTA lo que
 * decide el dominio puro (src/domain/updates): qué se ofrece, cómo se instala
 * en esta plataforma, qué artefacto se baja y con qué script se recambia.
 *
 * Contratos duros:
 *  - Empaquetado solamente: en dev toda búsqueda responde «al día» sin red.
 *  - Tolerante a fallo: ningún error de red/feed rompe la app ni bloquea el
 *    arranque — se emite `error` por el canal y se sigue.
 *  - Nada se descarga solo. Pulsar «Update» es la única decisión que se pide:
 *    lo que sigue —descargar, cerrar, instalar y volver a abrir— pasa solo.
 *  - La búsqueda al arrancar se puede apagar (EMMA es local-first); la manual
 *    sigue disponible.
 *
 * Windows y Linux instalan con electron-updater. macOS lleva firma ad-hoc y
 * Squirrel.Mac la rechaza: ahí la app baja el `.dmg` a Descargas, verifica su
 * sha512 contra el feed, monta el `.dmg`, copia la `.app` al lado de la
 * instalada, cierra, y un script desprendido cambia una por otra y la vuelve a
 * abrir. Si algo de eso no se puede, el `.dmg` queda en Descargas y se abre.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chmod, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app, shell, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { resolveInstallMethod, resolveUpdateAction } from '../../src/domain/updates/update-policy';
import type { UpdateStatus } from '../../src/domain/updates/update-status';
import {
  macBundlePath,
  macSwapScript,
  pickAppBundle,
  pickMacInstaller,
  releaseAssetUrl,
} from '../../src/domain/updates/mac-install';
import { lastCheckOf, parseUpdatePrefs, type UpdatePrefs } from '../../src/domain/updates/update-prefs';
import {
  canStartCheck,
  canStartDownload,
  shouldRunStartupCheck,
  type UpdateWork,
} from '../../src/domain/updates/update-guards';
import { downloadVerified } from './update-download';

export type { UpdateStatus };

/** Página del release: el camino de último recurso. */
const RELEASES_URL = 'https://github.com/raalzate/emma-desktop/releases/latest';

/** Retraso del chequeo de arranque: la ventana y la IA local cargan primero. */
const STARTUP_CHECK_DELAY_MS = 15_000;

/** La firma es ad-hoc; con firma real, macOS pasa al updater sin más cambios. */
const SIGNED = false;

type Platform = 'darwin' | 'win32' | 'linux';
const installMethod = () => resolveInstallMethod({ platform: process.platform as Platform, signed: SIGNED });

// Último estado emitido: el chequeo de arranque llega a los 15 s y la vista
// que lo muestra puede montarse después (#383).
let lastStatus: UpdateStatus | null = null;
/** Lo último que ofreció el feed: de ahí sale el instalador que se baja en macOS. */
let offered: { version: string; files: unknown } | null = null;
/**
 * Trabajo en curso: descargar o recambiar la app. Dura hasta que la app se
 * cierra o el instalador queda en Descargas; mientras tanto no empieza ni otra
 * descarga ni una búsqueda (tampoco la del arranque).
 */
let work: UpdateWork = 'idle';

/** El último estado emitido, para la vista que se monta tarde. */
export function lastUpdateStatus(): UpdateStatus | null {
  return lastStatus;
}

function broadcast(status: UpdateStatus): void {
  lastStatus = status;
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('update-status', status);
  }
}

const reasonOf = (err: unknown, fallback: string): string => (err instanceof Error && err.message) || fallback;

// --- Preferencias (userData/update-prefs.json) ---

const prefsFile = () => path.join(app.getPath('userData'), 'update-prefs.json');

export function getUpdatePrefs(): UpdatePrefs {
  try {
    return parseUpdatePrefs(JSON.parse(fs.readFileSync(prefsFile(), 'utf-8')));
  } catch {
    return parseUpdatePrefs(null);
  }
}

function savePrefs(prefs: UpdatePrefs): UpdatePrefs {
  try {
    fs.writeFileSync(prefsFile(), JSON.stringify(prefs), 'utf-8');
  } catch {
    // Un disco que falla no puede romper la app: la preferencia vale esta sesión.
  }
  return prefs;
}

export function setAutoCheck(autoCheck: boolean): UpdatePrefs {
  return savePrefs({ ...getUpdatePrefs(), autoCheck });
}

/** Emite el resultado de una búsqueda y lo anota como última comprobación. */
function finishCheck(status: UpdateStatus): void {
  const lastCheck = lastCheckOf(status, new Date().toISOString());
  if (lastCheck) savePrefs({ ...getUpdatePrefs(), lastCheck });
  broadcast(status);
}

// --- electron-updater (Windows y Linux) ---

let wired = false;

/** Cablea los eventos del updater UNA vez (electron-updater es singleton). */
function wireUpdater(): void {
  if (wired) return;
  wired = true;
  // La descarga nunca arranca sola: el dominio decide y el usuario acepta.
  autoUpdater.autoDownload = false;
  // Red de seguridad: si el reinicio inmediato no pudo, se aplica al salir.
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('download-progress', (p) => {
    broadcast({ state: 'downloading', percent: Math.round(p.percent) });
  });
  autoUpdater.on('update-downloaded', (info) => {
    work = 'installing';
    // Bajó: se aplica ya. Si el reinicio no arranca queda «lista» y la tarjeta
    // ofrece reiniciar a mano.
    broadcast({ state: 'installing', version: info.version });
    try {
      autoUpdater.quitAndInstall(false, true);
    } catch {
      work = 'idle';
      broadcast({ state: 'ready', version: info.version });
    }
  });
  autoUpdater.on('error', (err) => {
    // Sin red, feed caído, release sin latest.yml: aviso discreto y a seguir.
    work = 'idle';
    broadcast({ state: 'error', reason: reasonOf(err, 'The update failed.') });
  });
}

/** Busca updates y emite el estado. Nunca lanza; en dev responde «al día». */
export async function checkForUpdates(): Promise<void> {
  const current = app.getVersion();
  if (!app.isPackaged) {
    broadcast({ state: 'none', version: current });
    return;
  }
  if (!canStartCheck(work)) return; // descargar o recambiar no se tapa con otra búsqueda
  wireUpdater();
  broadcast({ state: 'checking' });
  try {
    const result = await autoUpdater.checkForUpdates();
    const latest = result?.updateInfo?.version ?? '';
    const action = resolveUpdateAction({
      current,
      latest,
      platform: process.platform as Platform,
      signed: SIGNED,
    });
    if (action === 'none') {
      finishCheck({ state: 'none', version: current });
      return;
    }
    offered = { version: latest, files: result?.updateInfo?.files };
    finishCheck({ state: 'available', version: latest, action });
  } catch (err) {
    finishCheck({ state: 'error', reason: reasonOf(err, 'Could not check for updates.') });
  }
}

/** El usuario pulsó «Update»: descarga y aplica según la plataforma. */
export async function downloadUpdate(): Promise<void> {
  if (!app.isPackaged || !canStartDownload(work)) return;
  const method = installMethod();
  if (method === 'manual') return openDownloadPage();
  if (method === 'bundle-swap') return downloadMacInstaller();
  wireUpdater();
  work = 'downloading';
  broadcast({ state: 'downloading', percent: 0 });
  try {
    // El evento `update-downloaded` instala y relanza.
    await autoUpdater.downloadUpdate();
  } catch (err) {
    work = 'idle';
    broadcast({ state: 'error', reason: reasonOf(err, 'Could not download the update.') });
  }
}

// --- macOS sin firma real: descarga del .dmg y recambio del bundle ---

/** Baja el `.dmg` de esta arquitectura a Descargas, lo verifica y lo instala. */
async function downloadMacInstaller(): Promise<void> {
  const version = offered?.version ?? '';
  const file = pickMacInstaller(offered?.files, process.arch);
  const url = file && releaseAssetUrl(version, file.url);
  if (!file || !url) {
    // El release no publicó un instalador para este equipo: queda la página.
    return openDownloadPage();
  }
  const dest = path.join(app.getPath('downloads'), file.url);
  work = 'downloading';
  broadcast({ state: 'downloading', percent: 0 });
  try {
    let lastPercent = 0;
    await downloadVerified({
      url,
      dest,
      sha512: file.sha512,
      fetchImpl: fetch,
      onProgress: (p) => {
        const percent = Math.floor(p);
        if (percent === lastPercent) return; // un evento por punto, no por trozo
        lastPercent = percent;
        broadcast({ state: 'downloading', percent });
      },
    });
  } catch (err) {
    work = 'idle';
    broadcast({ state: 'error', reason: reasonOf(err, 'Could not download the installer.') });
    return;
  }
  // El recambio sigue siendo trabajo en curso: termina al cerrar la app o al
  // dejar el instalador en Descargas.
  work = 'installing';
  await installDmg(dest, version);
}

/** Corre un comando y falla con su stderr: `hdiutil` y `ditto` explican bien qué pasó. */
function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}: ${stderr.trim()}`)),
    );
  });
}

/**
 * Reemplaza la `.app` en marcha por la del `.dmg` ya descargado y verificado.
 * La copia va al lado de la instalada (misma partición: el `mv` final es
 * atómico) y con `ditto`, que conserva los symlinks de los frameworks. Si algo
 * falla antes de cerrar, el `.dmg` queda en Descargas y se abre: la persona
 * termina a mano y la tarjeta ofrece «Show in Downloads».
 */
async function installDmg(dmg: string, version: string): Promise<void> {
  const target = macBundlePath(app.getPath('exe'));
  const leaveInDownloads = async () => {
    work = 'idle';
    broadcast({ state: 'downloaded', version, path: dmg });
    await shell.openPath(dmg);
  };
  if (!target) return leaveInDownloads();

  const fresh = `${target}.new`;
  let mount: string | undefined;
  try {
    broadcast({ state: 'installing', version });
    mount = await mkdtemp(path.join(os.tmpdir(), 'emma-update-'));
    // Sin verificar otra vez: el sha512 del archivo ya se comprobó contra el feed.
    await run('hdiutil', ['attach', '-nobrowse', '-noautoopen', '-noverify', '-quiet', '-mountpoint', mount, dmg]);
    const bundle = pickAppBundle(await readdir(mount));
    if (!bundle) throw new Error('The installer does not contain a single app.');

    await rm(fresh, { recursive: true, force: true });
    await run('ditto', [path.join(mount, bundle), fresh]);
    await run('hdiutil', ['detach', '-quiet', mount]);
    await rm(mount, { recursive: true, force: true }).catch(() => {});
    mount = undefined;

    const script = path.join(os.tmpdir(), `emma-swap-${process.pid}.sh`);
    await writeFile(script, macSwapScript({ pid: process.pid, target, fresh, installer: dmg }), 'utf8');
    await chmod(script, 0o700);
    spawn('/bin/sh', [script], { detached: true, stdio: 'ignore' }).unref();
    app.quit();
  } catch (err) {
    console.error('[updates] bundle swap failed:', reasonOf(err, 'unknown'));
    if (mount) {
      await run('hdiutil', ['detach', '-quiet', '-force', mount]).catch(() => {});
      await rm(mount, { recursive: true, force: true }).catch(() => {});
    }
    await rm(fresh, { recursive: true, force: true }).catch(() => {});
    await leaveInDownloads();
  }
}

/** Muestra en el Finder el instalador que quedó en Descargas. */
export function revealDownload(): void {
  if (lastStatus?.state === 'downloaded') shell.showItemInFolder(lastStatus.path);
}

/** El reinicio automático no pudo: el usuario lo pide a mano. */
export function installUpdate(): void {
  if (!app.isPackaged || lastStatus?.state !== 'ready') return;
  autoUpdater.quitAndInstall();
}

/** Último recurso: abrir la página del release. */
export async function openDownloadPage(): Promise<void> {
  await shell.openExternal(RELEASES_URL);
}

export function currentVersion(): string {
  return app.getVersion();
}

/** Chequeo de arranque, diferido y tolerante a fallo. Llamar en whenReady. */
export function scheduleStartupCheck(): void {
  if (!shouldRunStartupCheck({ packaged: app.isPackaged, autoCheck: getUpdatePrefs().autoCheck })) return;
  setTimeout(() => {
    // Se relee al disparar: apagarla en estos segundos cancela la búsqueda.
    if (!shouldRunStartupCheck({ packaged: app.isPackaged, autoCheck: getUpdatePrefs().autoCheck })) return;
    void checkForUpdates();
  }, STARTUP_CHECK_DELAY_MS);
}
