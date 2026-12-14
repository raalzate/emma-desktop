/**
 * Descarga del instalador desde la app (#392): lo que queda en Descargas es
 * el archivo entero y verificado, o nada.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { downloadVerified } from '../services/update-download';

const BODY = Buffer.from('instalador de mentira '.repeat(2000));
const SHA512 = crypto.createHash('sha512').update(BODY).digest('base64');

const respond = (body: Buffer | null, init: ResponseInit = {}) =>
  (async () => new Response(body ? new Uint8Array(body) : null, init)) as unknown as typeof fetch;

let dir: string;
let dest: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emma-update-'));
  dest = path.join(dir, 'EMMA-0.14.0-arm64.dmg');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('downloadVerified', () => {
  it('deja el archivo completo con su nombre y avisa el progreso', async () => {
    const seen: number[] = [];
    await downloadVerified({
      url: 'https://example.test/x.dmg',
      dest,
      sha512: SHA512,
      fetchImpl: respond(BODY, { headers: { 'content-length': String(BODY.length) } }),
      onProgress: (p) => seen.push(p),
    });
    expect(fs.readFileSync(dest).equals(BODY)).toBe(true);
    expect(fs.existsSync(`${dest}.part`)).toBe(false);
    expect(seen.at(-1)).toBe(100);
  });

  it('sin content-length no inventa un porcentaje', async () => {
    const seen: number[] = [];
    await downloadVerified({ url: 'https://example.test/x.dmg', dest, sha512: SHA512, fetchImpl: respond(BODY), onProgress: (p) => seen.push(p) });
    expect(seen).toEqual([]);
    expect(fs.existsSync(dest)).toBe(true);
  });

  it('si el sha512 no coincide, falla y no deja nada en disco', async () => {
    await expect(
      downloadVerified({ url: 'https://example.test/x.dmg', dest, sha512: 'AAAA', fetchImpl: respond(BODY), onProgress: () => {} }),
    ).rejects.toThrow(/checksum/i);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('una respuesta no-OK falla con el estado y no deja nada', async () => {
    await expect(
      downloadVerified({ url: 'https://example.test/x.dmg', dest, sha512: SHA512, fetchImpl: respond(null, { status: 404 }), onProgress: () => {} }),
    ).rejects.toThrow(/404/);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('un fallo no pisa un instalador bueno que ya estaba', async () => {
    fs.writeFileSync(dest, 'anterior');
    await expect(
      downloadVerified({ url: 'https://example.test/x.dmg', dest, sha512: 'AAAA', fetchImpl: respond(BODY), onProgress: () => {} }),
    ).rejects.toThrow();
    expect(fs.readFileSync(dest, 'utf8')).toBe('anterior');
  });
});
