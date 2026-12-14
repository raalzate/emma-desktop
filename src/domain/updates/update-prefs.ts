/**
 * Preferencias de actualización (#392, dominio puro): si se busca al abrir la
 * app y qué pasó la última vez que se buscó.
 *
 * EMMA es local-first: salir a la red al arrancar tiene que poder apagarse.
 * Apagar la búsqueda automática NO prohíbe la manual. El default es buscar:
 * enterarse de un arreglo es lo esperado; lo que nunca pasa solo es descargar
 * o instalar. Lo guardado en disco es entrada externa: se lee con guardas.
 */

import type { UpdateStatus } from "./update-status";

export type CheckOutcome = "none" | "available" | "error";

export interface LastCheck {
  /** ISO de cuándo terminó la búsqueda. */
  at: string;
  outcome: CheckOutcome;
  /** Versión ofrecida, sólo con `available`. */
  version?: string;
}

export interface UpdatePrefs {
  autoCheck: boolean;
  lastCheck?: LastCheck;
}

export const DEFAULT_UPDATE_PREFS: UpdatePrefs = { autoCheck: true };

const OUTCOMES: readonly CheckOutcome[] = ["none", "available", "error"];

function parseLastCheck(raw: unknown): LastCheck | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { at, outcome, version } = raw as Record<string, unknown>;
  if (typeof at !== "string" || !OUTCOMES.includes(outcome as CheckOutcome)) return undefined;
  const base = { at, outcome: outcome as CheckOutcome };
  return typeof version === "string" ? { ...base, version } : base;
}

/** Sólo un `false` explícito apaga la búsqueda: un valor raro no deja a nadie sin enterarse. */
export function parseUpdatePrefs(raw: unknown): UpdatePrefs {
  if (typeof raw !== "object" || raw === null) return DEFAULT_UPDATE_PREFS;
  const r = raw as Record<string, unknown>;
  const autoCheck = r.autoCheck !== false;
  const lastCheck = parseLastCheck(r.lastCheck);
  return lastCheck ? { autoCheck, lastCheck } : { autoCheck };
}

/** Qué se anota de una búsqueda terminada; `null` si el estado es intermedio. */
export function lastCheckOf(status: UpdateStatus, at: string): LastCheck | null {
  if (status.state === "none") return { at, outcome: "none" };
  if (status.state === "available") return { at, outcome: "available", version: status.version };
  if (status.state === "error") return { at, outcome: "error" };
  return null;
}

/** Una línea para Ajustes. Una fecha ilegible se muestra cruda, no «Invalid Date». */
export function describeLastCheck(lastCheck: LastCheck | undefined, format: (date: Date) => string): string {
  if (!lastCheck) return "Never checked for updates.";
  const date = new Date(lastCheck.at);
  const when = Number.isNaN(date.getTime()) ? lastCheck.at : format(date);
  const result =
    lastCheck.outcome === "available"
      ? `v${lastCheck.version ?? "?"} available`
      : lastCheck.outcome === "error"
        ? "could not check"
        : "up to date";
  return `Last checked: ${when} — ${result}.`;
}
