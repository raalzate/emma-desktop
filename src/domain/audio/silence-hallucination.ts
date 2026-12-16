/**
 * Whisper, ante un clip en silencio, no devuelve vacío: «alucina» relleno
 * típico («you», «Thank you.», «[BLANK_AUDIO]»). Guardar clip + tarjeta de eso
 * ensucia el repaso con dictados sin sentido.
 *
 * Criterio conservador (sólo afecta a GUARDAR clip + tarjeta; el turno de chat
 * se envía igual, y un «Thank you» real sigue siendo un turno legítimo):
 *  - marcadores no léxicos («[BLANK_AUDIO]», «(silence)», puntuación suelta) y
 *    «you» a secas: se descartan siempre; nadie dicta «you» como frase entera;
 *  - fórmulas de cortesía («thank you», «thanks for watching», «bye»): sólo si
 *    el clip es muy corto, porque dichas de verdad en una nota de voz duran más.
 * Comparación normalizada y exacta: «Thank you very much» nunca se descarta.
 */

/** Por debajo de esto una cortesía suelta se considera ruido, no habla. */
const VERY_SHORT_CLIP_MS = 1500;

const ALWAYS = new Set(["you", "blank_audio", "blank audio", "silence"]);
const WHEN_SHORT = new Set(["thank you", "thanks", "thanks for watching", "bye", "bye bye", "music", "noise"]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isSilenceHallucination(transcript: string, durationMs: number): boolean {
  const t = normalize(transcript);
  // Sin letras latinas pero con letras de otro alfabeto: es habla, no silencio.
  if (t === "") return !/\p{L}/u.test(transcript);
  if (ALWAYS.has(t)) return true;
  return durationMs <= VERY_SHORT_CLIP_MS && WHEN_SHORT.has(t);
}
