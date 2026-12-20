/**
 * STT local con Whisper vía `@huggingface/transformers` (transformers.js) —
 * reemplaza a faster-whisper. Corre en el renderer (WebGPU si hay, si no
 * WASM); el modelo se descarga y cachea la 1ª vez. Implementa el puerto
 * `Transcribe` del dominio. Qué modelo según el equipo: `whisper-profile.ts`.
 *
 * El import es dinámico para no cargar el runtime pesado hasta el primer uso.
 */

import { configureOrtWasm } from "@/infrastructure/ort/ort-wasm";
import { stripNonSpeechMarkers } from "@/domain/audio/non-speech-marker";
import {
  maxNewTokensFor,
  WASM_PROFILE,
  whisperProfileFor,
  type GpuSupport,
  type WhisperProfile,
} from "./whisper-profile";

let pipelinePromise: Promise<any> | null = null;

const NO_GPU: GpuSupport = { webgpu: false, shaderF16: false };

async function detectGpu(): Promise<GpuSupport> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<any> } }).gpu;
  if (!gpu) return NO_GPU;
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return NO_GPU;
    return { webgpu: true, shaderF16: Boolean(adapter.features?.has("shader-f16")) };
  } catch {
    return NO_GPU;
  }
}

async function loadPipeline(): Promise<any> {
  const { pipeline, env } = await import("@huggingface/transformers");
  configureOrtWasm(env); // el WASM sale de la app, no de un CDN (#247)
  const create = (p: WhisperProfile) =>
    pipeline("automatic-speech-recognition", p.model, { device: p.device, dtype: p.dtype });
  const profile = whisperProfileFor(await detectGpu());
  if (profile.device === "wasm") return create(profile);
  try {
    return await create(profile);
  } catch {
    // WebGPU anunciado pero la sesión no arranca (driver, memoria): mejor
    // un modelo menor en CPU que quedarse sin voz.
    return create(WASM_PROFILE);
  }
}

function getPipeline(): Promise<any> {
  if (pipelinePromise) return pipelinePromise;
  pipelinePromise = loadPipeline();
  pipelinePromise.catch(() => {
    pipelinePromise = null;
  });
  return pipelinePromise;
}

/**
 * Transcribe audio PCM mono float32 a 16 kHz (inglés). Implementa
 * `Transcribe = (audio) => Promise<string>` del dominio de audio. Los modelos
 * `.en` no admiten `language`/`task` (transformers.js lanza si se pasan).
 */
export async function transcribe(audio: Float32Array | number[]): Promise<string> {
  const asr = await getPipeline();
  const input = audio instanceof Float32Array ? audio : Float32Array.from(audio);
  const result = await asr(input, { max_new_tokens: maxNewTokensFor(input.length) });
  return stripNonSpeechMarkers(result?.text ?? "");
}
