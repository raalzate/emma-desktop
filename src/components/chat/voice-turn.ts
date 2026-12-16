/**
 * Puente entre la nota de voz del composer y el audio guardado (T27): formato
 * de grabación, guardado tolerante del clip y reparto del `audioId` en el turno.
 * Funciones puras o con el puerto inyectado: MediaRecorder real queda en el hook.
 */

import type { ChatTurn } from "@/domain/chat/simulation-session";
import { isSilenceHallucination } from "@/domain/audio/silence-hallucination";
import type { AudioFacade } from "@/interface/audio-facade";

export { recorderOptionsFor, VOICE_BITRATE, VOICE_MIME } from "@/infrastructure/audio/clip-recorder-options";

/** Lo que el hook de voz entrega junto a la transcripción. */
export interface VoiceClip {
  blob: Blob;
  durationMs: number;
}

export type VoiceTurnSaver = Pick<AudioFacade, "saveLearnerTurn">;

export interface SaveVoiceTurnArgs {
  audio: VoiceTurnSaver;
  conversationId: string;
  turn: number;
  transcript: string;
  /** Ausente en un turno escrito. */
  clip: VoiceClip | undefined;
  onError?: (error: unknown) => void;
  /** El clip no se guardó (la frase sí queda como tarjeta de texto). */
  onClipNotSaved?: (reason: ClipNotSavedReason) => void;
}

export type ClipNotSavedReason = "invalid" | "cap" | "io";

/** Aviso (en inglés) para el aprendiz; sólo el tope lleno es accionable, el resto no molesta. */
export function clipNotSavedNotice(reason: ClipNotSavedReason): { title: string; description: string } | null {
  if (reason !== "cap") return null;
  return {
    title: "Audio storage is full",
    description: "Your voice note was not saved, but the phrase is still in your review as text.",
  };
}

/** Guarda el clip del turno; nunca lanza: el audio es un extra, no frena la conversación. */
export async function saveVoiceTurn(a: SaveVoiceTurnArgs): Promise<string | null> {
  const transcript = a.transcript.trim();
  if (!a.clip || !transcript) return null;
  if (isSilenceHallucination(transcript, a.clip.durationMs)) return null;
  try {
    const data = new Uint8Array(await a.clip.blob.arrayBuffer());
    return await a.audio.saveLearnerTurn({
      conversationId: a.conversationId,
      turn: a.turn,
      transcript,
      data,
      durationMs: a.clip.durationMs,
      onClipNotSaved: a.onClipNotSaved,
    });
  } catch (error) {
    a.onError?.(error);
    return null;
  }
}

export function attachAudioId(messages: ChatTurn[], target: ChatTurn, audioId: string): ChatTurn[] {
  return messages.map((m) => (m === target ? { ...m, audioId } : m));
}

/** El turno N es el N-ésimo mensaje del aprendiz (mismo conteo que `turnCount`). */
export function clipsByTurn(messages: readonly ChatTurn[]): Record<number, string> {
  const out: Record<number, string> = {};
  let turn = 0;
  for (const m of messages) {
    if (m.role !== "user") continue;
    turn += 1;
    if (m.audioId) out[turn] = m.audioId;
  }
  return out;
}

/**
 * Guardados de clip en curso. El cierre de la sesión espera a `settled()` para
 * que el último turno no cierre sin su clip en la tarjeta (`clipOfTurn`).
 */
const SETTLE_TIMEOUT_MS = 4000;

export function createPendingTracker() {
  const pending = new Set<Promise<unknown>>();
  return {
    track(work: Promise<unknown>): void {
      const done = work.catch(() => {}).finally(() => pending.delete(done));
      pending.add(done);
    },
    /**
     * Con tope: un guardado que nunca resuelve (IPC colgado) no puede dejar el
     * cierre de la sesión en «running» para siempre; vencido el plazo, el cierre
     * sigue sin esos clips.
     */
    async settled(maxMs = SETTLE_TIMEOUT_MS): Promise<void> {
      if (pending.size === 0) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, maxMs)));
      await Promise.race([Promise.all([...pending]), timeout]);
      clearTimeout(timer);
    },
  };
}
