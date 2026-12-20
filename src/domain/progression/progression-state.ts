/** Estado de progresión CEFR por usuario. */

import { isCefrLevel, nextLevel, type CefrLevel } from "@/domain/cefr/cefr-ladder";

/** Estado persistido: nivel actual + aprobados consecutivos acumulados. */
export interface ProgressionState {
  userId: number;
  level: string;
  streak: number;
  /**
   * Promoción en curso: nivel superado cuyo cambio de perfil y archivado aún
   * no se confirmaron. Se escribe ANTES de tocar el perfil y se borra al final,
   * así un corte a mitad se completa en la sesión siguiente (nunca se pierde
   * ni se repite la promoción).
   */
  pendingFrom?: string;
}

/**
 * Nivel superado de una promoción a medias, o null. `pendingFrom` viene del
 * almacén JSON (Artículo 4): solo vale si es un nivel CEFR y el nivel guardado
 * es exactamente el siguiente; cualquier otro valor se descarta sin promover.
 */
export function pendingPromotionFrom(state: ProgressionState): CefrLevel | null {
  const from = state.pendingFrom;
  if (!isCefrLevel(from)) return null;
  return nextLevel(from) === state.level ? from : null;
}
