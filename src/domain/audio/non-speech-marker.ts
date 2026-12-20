/**
 * Whisper anota lo que no entiende como texto entre corchetes o paréntesis
 * («(speaking in foreign language)», «[MUSIC]», «*coughs*», «♪»). Con acento
 * fuerte eso llegaba al chat como si el aprendiz lo hubiera dicho; sin el
 * marcador, una transcripción vacía hace que la UI pida repetir.
 */

const MARKERS = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[♪♫]/g;

export function stripNonSpeechMarkers(text: string): string {
  return text.replace(MARKERS, " ").replace(/\s+/g, " ").trim();
}
