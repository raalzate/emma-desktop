/**
 * Modo del repaso (FR-010): texto (como hoy), audio (sólo dictados) o mixto.
 * `text` excluye `audio-recall`; mientras no existan esas tarjetas equivale a
 * no filtrar, así que el comportamiento por defecto no cambia.
 */

import { dueCards } from "./leitner";
import { isTeachableCard } from "./recall-check";
import type { SrsCard } from "./srs-card";

export type ReviewMode = "text" | "audio" | "mixed";

/**
 * Una tarjeta es «de audio» sólo si tiene clip. Con `clipsAvailable` (ids de
 * clip que siguen en disco, lo inyecta quien sí puede mirar el almacén) una
 * `audio-recall` cuyo clip se borró cuenta como texto; sin él, todas tienen clip.
 */
function isAudioCard(card: Pick<SrsCard, "kind" | "audioId">, clipsAvailable?: ReadonlySet<string>): boolean {
  if (card.kind !== "audio-recall") return false;
  if (!clipsAvailable) return true;
  return card.audioId !== undefined && clipsAvailable.has(card.audioId);
}

export function filterByMode<T extends Pick<SrsCard, "kind" | "audioId">>(
  cards: readonly T[],
  mode: ReviewMode,
  clipsAvailable?: ReadonlySet<string>,
): T[] {
  if (mode === "mixed") return [...cards];
  return cards.filter((c) => isAudioCard(c, clipsAvailable) === (mode === "audio"));
}

export type ModeCounts = Record<ReviewMode, number>;

/**
 * Cuántas tarjetas vencidas hay por modo, sin el tope de la sesión: usa la misma
 * regla de vencimiento, el mismo filtro de modo y el mismo descarte de
 * reformulaciones que la sesión, para que el selector diga la verdad.
 */
export function countDueByMode(
  cards: readonly SrsCard[],
  today: number,
  clipsAvailable?: ReadonlySet<string>,
): ModeCounts {
  const due = (dueCards(cards, today) as SrsCard[]).filter(isTeachableCard);
  return {
    text: filterByMode(due, "text", clipsAvailable).length,
    audio: filterByMode(due, "audio", clipsAvailable).length,
    mixed: due.length,
  };
}

/** Modo con el que abre el repaso: texto, salvo que sólo haya audio vencido. */
export function initialReviewMode(counts: ModeCounts): ReviewMode {
  return counts.text === 0 && counts.audio > 0 ? "audio" : "text";
}
