import { describe, expect, it } from "vitest";
import { stripNonSpeechMarkers } from "../non-speech-marker";

describe("stripNonSpeechMarkers", () => {
  it("con acento fuerte Whisper devuelve «(speaking in foreign language)»: no es habla, queda vacío", () => {
    expect(stripNonSpeechMarkers("(speaking in foreign language)")).toBe("");
    expect(stripNonSpeechMarkers(" [speaking in foreign language] ")).toBe("");
  });

  it("quita marcadores de ruido y música sueltos", () => {
    expect(stripNonSpeechMarkers("[BLANK_AUDIO]")).toBe("");
    expect(stripNonSpeechMarkers("♪ ♪")).toBe("");
    expect(stripNonSpeechMarkers("*coughs*")).toBe("");
  });

  it("conserva el habla y quita sólo el marcador incrustado", () => {
    expect(stripNonSpeechMarkers("I think so [MUSIC] we should deploy")).toBe("I think so we should deploy");
  });

  it("deja intacta una frase normal, puntuación incluida", () => {
    expect(stripNonSpeechMarkers("Yesterday, we worked on the login feature.")).toBe(
      "Yesterday, we worked on the login feature.",
    );
  });
});
