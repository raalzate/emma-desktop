import path from 'path';
import { ipcMain, IpcMainInvokeEvent, clipboard, app, systemPreferences } from 'electron';
import { z } from 'zod';
import {
  listLitertModels,
  downloadLitertModel,
  deleteLitertModel,
  revealLitertModel,
} from './services/litert-models';
import { setAiKey, deleteAiKey, aiKeyStatus, remoteGenerate } from './services/ai-remote';
import { parseKeySetArgs, parseRemoteGenerateArgs } from './services/ai-remote-http';
import { getSystemInfo } from './services/system-info';
import { generateNativeTts, warmNativeTts } from './services/tts-native';
import { parseGenerateArgs } from './services/tts-native/protocol';
import {
  checkForUpdates,
  currentVersion,
  downloadUpdate,
  getUpdatePrefs,
  installUpdate,
  lastUpdateStatus,
  openDownloadPage,
  revealDownload,
  setAutoCheck,
} from './services/auto-update';
import { storeGet, storeSet } from './services/store';
import { createAudioStore, liveConversationIds } from './services/audio-store';
import { createAudioHandlers } from './services/audio-ipc';

/**
 * IPC del proceso main de EMMA. La IA local (Gemma) corre en el RENDERER
 * (LiteRT-LM/WebGPU); aquí quedan: modelos .litertlm, IA remota (llaves cifradas),
 * info del sistema, portapapeles y el almacén JSON de datos del usuario.
 */
export function registerIpcHandlers(): void {
  // --- Modelos LiteRT-LM (.litertlm) ---
  ipcMain.handle('litert-models-list', async () => listLitertModels());
  ipcMain.handle('litert-model-download', async (event: IpcMainInvokeEvent, id: string) =>
    downloadLitertModel(id as any, (percent) =>
      event.sender.send('litert-model-progress', { id, percent })
    )
  );
  ipcMain.handle('litert-model-delete', async (_e, id: string) => deleteLitertModel(id));
  ipcMain.handle('litert-model-reveal', async (_e, id: string) => revealLitertModel(id));

  // --- IA remota (llaves cifradas + generación) ---
  // La entrada del renderer se valida con Zod antes de tocar llaves o red (Artículo 4).
  ipcMain.handle('ai-key-set', async (_e, provider: unknown, key: unknown) => {
    const args = parseKeySetArgs(provider, key);
    return setAiKey(args.provider, args.key);
  });
  ipcMain.handle('ai-key-delete', async (_e, provider: unknown) =>
    deleteAiKey(parseKeySetArgs(provider, '').provider)
  );
  ipcMain.handle('ai-key-status', async () => aiKeyStatus());
  ipcMain.handle('ai-remote-generate', async (_e, args: unknown) => remoteGenerate(parseRemoteGenerateArgs(args)));

  // --- Voz nativa: Kokoro con onnxruntime-node en un utilityProcess (#269) ---
  ipcMain.handle('tts-native-warm', async () => warmNativeTts());
  ipcMain.handle('tts-native-generate', async (_e, args: unknown) => {
    const { text, voice } = parseGenerateArgs(args);
    return generateNativeTts(text, voice);
  });

  // --- Info del sistema (vista de Configuración) ---
  ipcMain.handle('system-info', async () => getSystemInfo());

  // --- Almacén JSON de datos del usuario (perfil, progreso, sesiones…) ---
  ipcMain.handle('store-get', async (_e, key: string) => storeGet(key));
  ipcMain.handle('store-set', async (_e, key: string, value: Record<string, unknown>) =>
    storeSet(key, value)
  );

  // --- Audio guardado del repaso (binario fuera del store JSON; Zod en el borde) ---
  // Misma base que store.ts (EMMA_DB_DIR o userData/emma): audio/ queda junto a store/.
  const audioRoot = process.env.EMMA_DB_DIR || path.join(app.getPath('userData'), 'emma');
  const audioStore = createAudioStore(audioRoot);
  try {
    // Limpia huérfanos de un cierre a medias (SC-002) y los clips de chats que
    // ya no existen (si el borrado del audio falló al borrar la conversación).
    audioStore.reconcile(liveConversationIds(storeGet('chatConversations')));
  } catch (error) {
    console.error('[audio] reconcile falló:', error);
  }
  const audio = createAudioHandlers({
    store: audioStore,
    log: (...args) => console.error(...args),
    micStatus: () => systemPreferences.getMediaAccessStatus('microphone'),
  });
  ipcMain.handle('audio-clip-save', async (_e, args: unknown) => audio.save(args));
  ipcMain.handle('audio-clip-read', async (_e, id: unknown) => audio.read(id));
  ipcMain.handle('audio-clip-remove', async (_e, ids: unknown) => audio.remove(ids));
  ipcMain.handle('audio-clip-remove-conversation', async (_e, id: unknown) => audio.removeConversation(id));
  ipcMain.handle('audio-clip-remove-all', async () => audio.removeAll());
  ipcMain.handle('audio-clip-list', async () => audio.list());
  ipcMain.handle('audio-usage', async () => audio.usage());
  ipcMain.handle('mic-access-status', async () => audio.micStatus());

  // --- Actualizaciones (spec #137; registradas recién en #383) ---
  // Nada se descarga ni instala sin que el usuario lo pida (#392). La única
  // entrada del renderer es la preferencia de búsqueda, validada con Zod.
  ipcMain.handle('updates-check', async () => checkForUpdates());
  ipcMain.handle('updates-download', async () => downloadUpdate());
  ipcMain.handle('updates-install', async () => installUpdate());
  ipcMain.handle('updates-open-download', async () => openDownloadPage());
  ipcMain.handle('updates-current-version', async () => currentVersion());
  ipcMain.handle('updates-last-status', async () => lastUpdateStatus());
  ipcMain.handle('updates-reveal', async () => revealDownload());
  ipcMain.handle('updates-prefs-get', async () => getUpdatePrefs());
  ipcMain.handle('updates-prefs-set', async (_e, autoCheck: unknown) => setAutoCheck(z.boolean().parse(autoCheck)));

  // --- Portapapeles ---
  ipcMain.handle('copy-to-clipboard', async (_e, text: string) => {
    try {
      clipboard.writeText(text);
      return true;
    } catch (error) {
      console.error('Error copiando al portapapeles:', error);
      return false;
    }
  });
}
