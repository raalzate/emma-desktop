/**
 * Corre el cierre de la escena con su marca de inicio y fin. El composer se
 * oculta al empezar (un turno enviado ahí quedaría fuera de la lección); si la
 * generación falla, el cierre se deshace para que el composer vuelva y la
 * persona pueda seguir o reintentar.
 */

export interface ClosingRun {
  onStart: () => void;
  onAbort: () => void;
  onDone: () => void;
  work: () => Promise<void>;
}

export async function runClosing(r: ClosingRun): Promise<void> {
  r.onStart();
  try {
    await r.work();
  } catch (err) {
    console.warn("[closing] lesson generation failed", err);
    r.onAbort();
  } finally {
    r.onDone();
  }
}
