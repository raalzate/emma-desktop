/**
 * Libro de errores de la sesión. La gramática corre DESPUÉS de cada respuesta
 * (T9 de #323), así que al cerrar la escena puede quedar un chequeo en la cola
 * del motor. El cierre espera al libro y lee todos los errores; leerlos del
 * último render dejaba fuera los del último turno (models/chat-turn.tla.ts).
 */

import type { SilentError } from "@/domain/chat/silent-error";

/** Tope de espera: un chequeo colgado no deja el cierre en «running». */
const SETTLE_TIMEOUT_MS = 20_000;

export function createGrammarLedger(initial: readonly SilentError[] = []) {
  const errors: SilentError[] = [...initial];
  const pending = new Set<Promise<void>>();
  return {
    /** Registra un chequeo; sus errores entran al libro cuando resuelve. */
    record(check: Promise<SilentError[]>): void {
      const done: Promise<void> = check
        .then((found) => {
          errors.push(...found);
        })
        .catch(() => {})
        .finally(() => pending.delete(done));
      pending.add(done);
    },
    /** Espera los chequeos en cola (con tope) y devuelve todos los errores. */
    async settled(maxMs = SETTLE_TIMEOUT_MS): Promise<SilentError[]> {
      if (pending.size > 0) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, maxMs)));
        await Promise.race([Promise.all([...pending]), timeout]);
        clearTimeout(timer);
      }
      return [...errors];
    },
  };
}
