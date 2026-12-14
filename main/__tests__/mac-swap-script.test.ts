/**
 * El script de recambio de macOS (#392), ejecutado de verdad contra carpetas
 * temporales: es lo que corre cuando la app ya cerró y nadie mira. `open` se
 * reemplaza por un doble que anota qué se abrió.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { macSwapScript } from '../../src/domain/updates/mac-install';

const DEAD_PID = 2 ** 22 + 12345; // por encima del máximo de PIDs: nunca existe

let dir: string;
let target: string;
let fresh: string;
let installer: string;

const version = (bundle: string) => fs.readFileSync(path.join(bundle, 'version'), 'utf8');
const opened = () => (fs.existsSync(path.join(dir, 'opened')) ? fs.readFileSync(path.join(dir, 'opened'), 'utf8').trim().split('\n') : []);

function makeBundle(bundle: string, v: string): void {
  fs.mkdirSync(bundle, { recursive: true });
  fs.writeFileSync(path.join(bundle, 'version'), v);
}

function runSwap(): void {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'open'), '#!/bin/sh\necho "$1" >> "$OPENED"\n', { mode: 0o755 });
  const script = path.join(dir, 'swap.sh');
  fs.writeFileSync(script, macSwapScript({ pid: DEAD_PID, target, fresh, installer }), { mode: 0o700 });
  execFileSync('/bin/sh', [script], { env: { ...process.env, OPENED: path.join(dir, 'opened'), PATH: `${bin}:${process.env.PATH}` },
    stdio: 'pipe',
  });
}

describe.skipIf(process.platform === 'win32')('script de recambio del bundle', () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "emma swap it's-"));
    target = path.join(dir, 'EMMA.app');
    fresh = `${target}.new`;
    installer = path.join(dir, 'EMMA.dmg');
    fs.writeFileSync(installer, 'dmg');
  });
  afterEach(() => {
    fs.chmodSync(dir, 0o755);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('cambia la app por la nueva, la abre y borra el instalador', () => {
    makeBundle(target, 'vieja');
    makeBundle(fresh, 'nueva');
    runSwap();
    expect(version(target)).toBe('nueva');
    expect(fs.existsSync(fresh)).toBe(false);
    expect(fs.existsSync(`${target}.old`)).toBe(false);
    expect(fs.existsSync(installer)).toBe(false);
    expect(opened()).toEqual([target]);
  });

  it('si la copia nueva no está, la vieja vuelve a su lugar y se abre con el instalador', () => {
    makeBundle(target, 'vieja');
    runSwap();
    expect(version(target)).toBe('vieja');
    expect(fs.existsSync(`${target}.old`)).toBe(false);
    expect(fs.existsSync(installer)).toBe(true);
    expect(opened()).toEqual([installer, target]);
  });
});
