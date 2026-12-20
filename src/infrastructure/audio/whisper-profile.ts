/**
 * Qué Whisper corre y cómo, según el equipo. Medido con inglés de acento
 * hispano pasado por el mismo Opus 32 kbps de la nota de voz (% de palabras
 * mal, Paulina / Mónica): el base multilingüe q8 de antes 23 / 42; small.en
 * en WebGPU 14 / 22 a ~0,8 s por nota; base.en q8 en WASM 10 / 33. small.en
 * en WASM acierta igual pero tarda ~10 s por nota (la app no tiene
 * aislamiento cross-origin, así que WASM corre en un solo hilo).
 */

import type { DataType } from "@huggingface/transformers";

type Dtype = DataType | Record<string, DataType>;

export interface WhisperProfile {
  model: string;
  device: "webgpu" | "wasm";
  dtype: Dtype;
}

export interface GpuSupport {
  webgpu: boolean;
  shaderF16: boolean;
}

export const WASM_PROFILE: WhisperProfile = {
  model: "onnx-community/whisper-base.en",
  device: "wasm",
  dtype: "q8",
};

export function whisperProfileFor(gpu: GpuSupport): WhisperProfile {
  if (!gpu.webgpu) return WASM_PROFILE;
  return {
    model: "onnx-community/whisper-small.en",
    device: "webgpu",
    dtype: { encoder_model: gpu.shaderF16 ? "fp16" : "fp32", decoder_model_merged: "q4" },
  };
}

const SAMPLE_RATE = 16_000;
const TOKENS_PER_SECOND = 6; // el habla rápida ronda 4–5 tokens/s
const TOKEN_MARGIN = 8;
const DECODER_LIMIT = 440; // 448 del decoder menos los tokens de arranque

/**
 * Sin tope, ante una palabra suelta Whisper puede repetir en bucle
 * («sit sit sit…») hasta agotar el decoder: segundos perdidos y basura en el chat.
 */
export function maxNewTokensFor(samples: number): number {
  const seconds = samples / SAMPLE_RATE;
  return Math.min(Math.ceil(seconds * TOKENS_PER_SECOND) + TOKEN_MARGIN, DECODER_LIMIT);
}
