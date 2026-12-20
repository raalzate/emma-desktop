/**
 * Concurrencia del updater (informe de verificación formal, defectos 10–12):
 * las trazas que encontró el modelo `models/app-update.tla.ts`, reproducidas
 * contra el servicio real con Electron simulado.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sent: Array<{ state: string }> = [];
let userData = '';

const autoUpdater = {
  autoDownload: true,
  autoInstallOnAppQuit: false,
  on: vi.fn(),
  checkForUpdates: vi.fn(),
  downloadUpdate: vi.fn(),
  quitAndInstall: vi.fn(),
};
const downloadVerified = vi.fn();

vi.mock('electron', () => ({
  app: {
    isPackaged: true,
    getVersion: () => '0.14.0',
    getPath: (name: string) =>
      name === 'exe' ? '/Applications/EMMA.app/Contents/MacOS/EMMA' : name === 'userData' ? userData : os.tmpdir(),
    quit: vi.fn(),
  },
  shell: { openPath: vi.fn(), openExternal: vi.fn(), showItemInFolder: vi.fn() },
  BrowserWindow: {
    getAllWindows: () => [{ webContents: { send: (_: string, s: { state: string }) => sent.push(s) } }],
  },
}));
vi.mock('electron-updater', () => ({ autoUpdater }));
vi.mock('../services/update-download', () => ({ downloadVerified }));
// `hdiutil` nunca termina: el recambio queda en curso mientras la prueba actúa.
vi.mock('node:child_process', () => ({
  spawn: () => {
    const child = new EventEmitter() as EventEmitter & { stderr: EventEmitter; unref: () => void };
    child.stderr = new EventEmitter();
    child.unref = () => {};
    return child;
  },
}));

const feed = {
  updateInfo: {
    version: '0.15.0',
    files: [{ url: 'EMMA-0.15.0-arm64.dmg', sha512: 'abc', size: 1 }],
  },
};

const flush = () => new Promise((r) => setTimeout(r, 0));
const realPlatform = process.platform;
const realArch = process.arch;

async function load() {
  vi.resetModules();
  return import('../services/auto-update.js');
}

beforeEach(() => {
  sent.length = 0;
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'emma-update-test-'));
  Object.defineProperty(process, 'platform', { value: 'darwin' });
  Object.defineProperty(process, 'arch', { value: 'arm64' });
  autoUpdater.checkForUpdates.mockReset().mockResolvedValue(feed);
  downloadVerified.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(process, 'platform', { value: realPlatform });
  Object.defineProperty(process, 'arch', { value: realArch });
  fs.rmSync(userData, { recursive: true, force: true });
});

describe('auto-update · recambio de la .app en macOS', () => {
  it('una búsqueda durante el recambio no lo tapa con «available»', async () => {
    const svc = await load();
    await svc.checkForUpdates();
    void svc.downloadUpdate();
    for (let i = 0; i < 5; i++) await flush();
    expect(svc.lastUpdateStatus()?.state).toBe('installing');

    await svc.checkForUpdates(); // el timer de arranque dispara en este momento

    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(svc.lastUpdateStatus()?.state).toBe('installing');
  });

  it('pulsar «Update» otra vez durante el recambio no baja un segundo .dmg', async () => {
    const svc = await load();
    await svc.checkForUpdates();
    void svc.downloadUpdate();
    for (let i = 0; i < 5; i++) await flush();

    void svc.downloadUpdate();
    await flush();

    expect(downloadVerified).toHaveBeenCalledTimes(1);
  });
});

describe('auto-update · búsqueda al arrancar', () => {
  it('apagar «buscar al abrir» antes de los 15 s cancela la búsqueda', async () => {
    vi.useFakeTimers();
    const svc = await load();
    svc.scheduleStartupCheck();
    svc.setAutoCheck(false);

    await vi.advanceTimersByTimeAsync(15_000);

    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
  });

  it('con la preferencia encendida, busca a los 15 s', async () => {
    vi.useFakeTimers();
    const svc = await load();
    svc.scheduleStartupCheck();

    await vi.advanceTimersByTimeAsync(15_000);

    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
  });
});
