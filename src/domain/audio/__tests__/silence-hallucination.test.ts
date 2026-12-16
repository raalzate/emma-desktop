import { describe, it, expect } from "vitest";
import { isSilenceHallucination } from "../silence-hallucination";

describe("isSilenceHallucination", () => {
  it("marcadores de silencio y puntuación suelta se descartan siempre", () => {
    for (const t of ["[BLANK_AUDIO]", "(silence)", "[silence]", ".", "...", "  ", "[ Silence ]"]) {
      expect(isSilenceHallucination(t, 5000)).toBe(true);
    }
  });

  it("«you» solo es la alucinación típica de Whisper ante el silencio, con cualquier duración", () => {
    expect(isSilenceHallucination("you", 4000)).toBe(true);
    expect(isSilenceHallucination("You.", 4000)).toBe(true);
  });

  it("«thank you» y «thanks for watching» se descartan sólo si el clip es muy corto", () => {
    expect(isSilenceHallucination("Thank you.", 800)).toBe(true);
    expect(isSilenceHallucination("Thanks for watching!", 1200)).toBe(true);
    expect(isSilenceHallucination("Thank you.", 3000)).toBe(false);
  });

  it("una frase real no se descarta aunque contenga esas palabras", () => {
    expect(isSilenceHallucination("Thank you very much", 800)).toBe(false);
    expect(isSilenceHallucination("I would like a coffee", 500)).toBe(false);
    expect(isSilenceHallucination("Are you ready", 900)).toBe(false);
  });

  it("«Music.» o «Noise.» dichos en una nota de duración normal son habla", () => {
    expect(isSilenceHallucination("Music.", 2500)).toBe(false);
    expect(isSilenceHallucination("Noise", 2500)).toBe(false);
    expect(isSilenceHallucination("[Music]", 900)).toBe(true);
  });

  it("una transcripción con letras no latinas no es silencio", () => {
    expect(isSilenceHallucination("こんにちは", 2500)).toBe(false);
  });
});
