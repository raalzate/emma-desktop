/**
 * Compuerta del turno de chat: cuándo se acepta un envío del aprendiz y cuándo
 * una respuesta de la persona que llega tarde.
 *
 * El "why" (verificación con TLA-ts, models/chat-turn.tla.ts): el cierre de la
 * escena corre en paralelo al turno. Con el composer activo mientras se generaba
 * la lección, un turno enviado en ese lapso quedaba fuera de ella, y su
 * respuesta podía agregarse con la escena ya cerrada.
 */

export interface SendGate {
  text: string;
  /** Hay un turno en vuelo. */
  busy: boolean;
  sceneComplete: boolean;
  /** La lección de cierre se está generando. */
  closing: boolean;
}

/** ¿Se acepta este envío del aprendiz? */
export function canSendTurn(g: SendGate): boolean {
  if (!g.text.trim()) return false;
  return !g.busy && !g.sceneComplete && !g.closing;
}

/** ¿Se agrega la respuesta que acaba de llegar? No, si la escena ya cerró. */
export function acceptsReply(g: { sceneComplete: boolean; closing: boolean }): boolean {
  return !g.sceneComplete && !g.closing;
}
