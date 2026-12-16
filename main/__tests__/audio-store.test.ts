import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAudioStore, liveConversationIds, type AudioStoreService } from '../services/audio-store';
import type { AudioClipMetaWire } from '../services/audio-protocol';

let root: string;
let store: AudioStoreService;

const meta = (id: string, extra: Partial<AudioClipMetaWire> = {}): AudioClipMetaWire => ({
  id,
  origin: 'learner',
  text: 'hello there',
  durationMs: 1000,
  bytes: 6,
  createdAt: 1,
  ...extra,
});
const AHORA = 30 * 24 * 60 * 60 * 1000; // los clips de prueba nacen en createdAt: 1
const bytes = () => new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2]);
const clipsDir = () => path.join(root, 'audio', 'clips');

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'emma-audio-'));
  store = createAudioStore(root);
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('audio-store · guardar y leer', () => {
  it('guarda un clip y lo lee con sus metadatos', () => {
    store.saveClip(meta('a1'), bytes());
    const clip = store.readClip('a1');
    expect(clip?.meta.id).toBe('a1');
    expect(Array.from(clip?.data ?? [])).toEqual(Array.from(bytes()));
    expect(fs.existsSync(path.join(clipsDir(), 'a1.webm'))).toBe(true);
  });

  it('devuelve null si el clip no existe', () => {
    expect(store.readClip('nada')).toBeNull();
  });

  it('guardar el mismo id sobrescribe sin duplicar en el índice', () => {
    store.saveClip(meta('a1', { text: 'uno' }), bytes());
    store.saveClip(meta('a1', { text: 'dos' }), bytes());
    expect(store.listClips()).toHaveLength(1);
    expect(store.readClip('a1')?.meta.text).toBe('dos');
  });

  it('no deja archivos temporales tras guardar', () => {
    store.saveClip(meta('a1'), bytes());
    const sobras = [...fs.readdirSync(clipsDir()), ...fs.readdirSync(path.join(root, 'audio'))].filter((f) =>
      f.endsWith('.tmp'),
    );
    expect(sobras).toEqual([]);
  });

  it('rechaza un id que escaparía del directorio (defensa en profundidad)', () => {
    expect(() => store.saveClip(meta('../fuera'), bytes())).toThrow();
    expect(() => store.readClip('../fuera')).toThrow();
  });
});

describe('audio-store · borrar y uso', () => {
  it('remove borra archivo e índice y cuenta sólo los realmente borrados', () => {
    store.saveClip(meta('a1'), bytes());
    store.saveClip(meta('a2'), bytes());
    expect(store.removeClips(['a1', 'no-existe'])).toBe(1);
    expect(store.readClip('a1')).toBeNull();
    expect(fs.existsSync(path.join(clipsDir(), 'a1.webm'))).toBe(false);
    expect(store.listClips().map((m) => m.id)).toEqual(['a2']);
  });

  it('removeByConversation borra sólo los de esa conversación', () => {
    store.saveClip(meta('a1', { conversationId: 'c1' }), bytes());
    store.saveClip(meta('a2', { conversationId: 'c2' }), bytes());
    expect(store.removeByConversation('c1')).toBe(1);
    expect(store.listClips().map((m) => m.id)).toEqual(['a2']);
  });

  it('removeAll deja el almacén vacío', () => {
    store.saveClip(meta('a1'), bytes());
    store.removeAll();
    expect(store.listClips()).toEqual([]);
    expect(fs.readdirSync(clipsDir())).toEqual([]);
  });

  it('usage suma conteo y bytes del índice', () => {
    store.saveClip(meta('a1', { bytes: 6 }), bytes());
    store.saveClip(meta('a2', { bytes: 6 }), bytes());
    expect(store.usage()).toEqual({ count: 2, bytes: 12 });
  });
});

describe('audio-store · reconcile (SC-002)', () => {
  it('borra archivos sin entrada y entradas sin archivo', () => {
    store.saveClip(meta('a1'), bytes());
    store.saveClip(meta('a2'), bytes());
    fs.writeFileSync(path.join(clipsDir(), 'huerfano.webm'), bytes());
    fs.writeFileSync(path.join(clipsDir(), 'resto.webm.tmp'), bytes());
    fs.rmSync(path.join(clipsDir(), 'a2.webm'));

    const r = store.reconcile();

    expect(r).toEqual({ orphanFiles: 2, missingFiles: 1, orphanClips: 0 });
    expect(store.listClips().map((m) => m.id)).toEqual(['a1']);
    expect(fs.readdirSync(clipsDir())).toEqual(['a1.webm']);
  });

  it('un índice corrupto se trata como vacío y limpia los archivos', () => {
    store.saveClip(meta('a1'), bytes());
    fs.writeFileSync(path.join(root, 'audio', 'index.json'), '{rota');
    store.reconcile();
    expect(store.listClips()).toEqual([]);
    expect(fs.readdirSync(clipsDir())).toEqual([]);
  });

  it('con el directorio sin crear no falla', () => {
    expect(createAudioStore(path.join(root, 'nuevo')).reconcile()).toEqual({ orphanFiles: 0, missingFiles: 0, orphanClips: 0 });
  });
});

describe('audio-store · reconcile con conversaciones vivas (huérfanos por borrado fallido)', () => {
  it('borra los clips de conversaciones que ya no existen y conserva el resto', () => {
    store.saveClip(meta('v1', { conversationId: 'viva' }), bytes());
    store.saveClip(meta('m1', { conversationId: 'muerta' }), bytes());
    store.saveClip(meta('m2', { conversationId: 'muerta' }), bytes());
    store.saveClip(meta('suelto'), bytes()); // sin conversación (p. ej. un intento de repaso)

    const r = store.reconcile(['viva'], AHORA);

    expect(r.orphanClips).toBe(2);
    expect(store.listClips().map((m) => m.id).sort()).toEqual(['suelto', 'v1']);
    expect(fs.readdirSync(clipsDir()).sort()).toEqual(['suelto.webm', 'v1.webm']);
  });

  // Borrar audio del aprendiz al arrancar es irreversible: sólo lo que lleva
  // días huérfano, nunca lo reciente (una conversación que no alcanzó a
  // guardarse antes de un cierre brusco) ni las frases de EMMA, que se
  // comparten entre conversaciones.
  it('no borra clips recientes de una conversación que no aparece', () => {
    store.saveClip(meta('r1', { conversationId: 'sin-guardar', createdAt: AHORA - 60_000 }), bytes());
    expect(store.reconcile(['viva'], AHORA).orphanClips).toBe(0);
    expect(store.listClips()).toHaveLength(1);
  });

  it('no borra las frases de EMMA aunque su conversación ya no exista', () => {
    store.saveClip(meta('e1', { origin: 'emma', conversationId: 'muerta' }), bytes());
    expect(store.reconcile(['viva'], AHORA).orphanClips).toBe(0);
    expect(store.listClips()).toHaveLength(1);
  });

  it('sin lista de conversaciones vivas no borra nada por conversación', () => {
    store.saveClip(meta('m1', { conversationId: 'muerta' }), bytes());
    expect(store.reconcile().orphanClips).toBe(0);
    expect(store.listClips()).toHaveLength(1);
  });
});

describe('liveConversationIds', () => {
  it('lee los ids de todos los buckets del documento chatConversations', () => {
    const doc = { local: { conversations: [{ id: 'a' }, { id: 'b' }] } };
    expect(liveConversationIds(doc)).toEqual(['a', 'b']);
  });

  it('un bucket válido sin conversaciones es una lista vacía (todas borradas)', () => {
    expect(liveConversationIds({ local: { conversations: [] } })).toEqual([]);
  });

  it('un documento vacío o con otra forma (store ausente/corrupto) devuelve undefined: no se barre nada', () => {
    expect(liveConversationIds({})).toBeUndefined();
    expect(liveConversationIds({ local: 'rota' })).toBeUndefined();
    expect(liveConversationIds({ local: { conversations: [{ sinId: 1 }] } })).toEqual([]);
  });
});
