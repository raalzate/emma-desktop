/**
 * Descarga verificada de un instalador (#392). Sin Electron: recibe `fetch`
 * por argumento, así se prueba contra un directorio temporal.
 *
 * Se escribe a un `.part` y se renombra al final: una descarga cortada o
 * alterada no puede quedar con el nombre del instalador bueno esperando a que
 * alguien la abra. El `sha512` es el que publica el feed del release.
 */

import crypto from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface DownloadOptions {
  url: string;
  /** Ruta final del archivo. */
  dest: string;
  /** sha512 esperado, en base64. */
  sha512: string;
  fetchImpl: typeof fetch;
  /** Porcentaje 0–100; sólo se llama si el servidor dice el tamaño. */
  onProgress: (percent: number) => void;
}

export async function downloadVerified({ url, dest, sha512, fetchImpl, onProgress }: DownloadOptions): Promise<void> {
  const part = `${dest}.part`;
  await mkdir(path.dirname(dest), { recursive: true });
  await rm(part, { force: true });
  try {
    const res = await fetchImpl(url, { redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`The download server answered ${res.status}.`);
    const total = Number(res.headers.get('content-length') ?? 0);

    const hash = crypto.createHash('sha512');
    let received = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _enc, done) {
        hash.update(chunk);
        received += chunk.length;
        if (total > 0) onProgress(Math.min(100, (received / total) * 100));
        done(null, chunk);
      },
    });
    const body = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
    await pipeline(body, meter, createWriteStream(part));

    if (hash.digest('base64') !== sha512) throw new Error('The downloaded installer failed its checksum.');
    await rename(part, dest);
  } catch (err) {
    await rm(part, { force: true }).catch(() => {});
    throw err;
  }
}
