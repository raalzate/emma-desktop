import { describe, expect, it } from "vitest";
import { maxNewTokensFor, whisperProfileFor, WASM_PROFILE } from "../whisper-profile";

describe("whisperProfileFor", () => {
  it("con WebGPU y fp16 usa small.en con encoder fp16: el más preciso con acento y ~0,8 s por nota", () => {
    expect(whisperProfileFor({ webgpu: true, shaderF16: true })).toEqual({
      model: "onnx-community/whisper-small.en",
      device: "webgpu",
      dtype: { encoder_model: "fp16", decoder_model_merged: "q4" },
    });
  });

  it("con WebGPU sin fp16 el encoder va en fp32 (fp16 lanzaría al crear la sesión)", () => {
    expect(whisperProfileFor({ webgpu: true, shaderF16: false }).dtype).toEqual({
      encoder_model: "fp32",
      decoder_model_merged: "q4",
    });
  });

  it("sin WebGPU cae a base.en q8 en WASM: small.en ahí tarda ~10 s por nota", () => {
    expect(whisperProfileFor({ webgpu: false, shaderF16: false })).toBe(WASM_PROFILE);
    expect(WASM_PROFILE).toEqual({ model: "onnx-community/whisper-base.en", device: "wasm", dtype: "q8" });
  });
});

describe("maxNewTokensFor", () => {
  it("acota los tokens a la duración: una palabra suelta no puede volverse «sit sit sit…»", () => {
    expect(maxNewTokensFor(16_000)).toBe(14); // 1 s
    expect(maxNewTokensFor(8_000)).toBe(11); // 0,5 s
  });

  it("una nota larga conserva margen holgado y nunca pasa del límite del decoder", () => {
    expect(maxNewTokensFor(16_000 * 10)).toBe(68);
    expect(maxNewTokensFor(16_000 * 60)).toBe(368);
    expect(maxNewTokensFor(16_000 * 90)).toBe(440);
  });
});
