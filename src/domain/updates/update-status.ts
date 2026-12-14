/**
 * Estado del updater tal como viaja del main al renderer (spec #137 FR-004).
 *
 * Lo que llega por IPC es entrada externa (Artículo 4): se valida con guardas
 * antes de tocar la UI. Basura ⇒ null y la UI la ignora; una acción desconocida
 * degrada a `manual`, porque avisar con un enlace de descarga nunca rompe nada.
 * Dominio puro.
 */

export type UpdateStatus =
  | { state: "checking" }
  | { state: "none"; version: string }
  | { state: "available"; version: string; action: "auto" | "manual" }
  | { state: "downloading"; percent: number }
  /** Descargada y aplicándose sola: la app se cierra y vuelve a abrir (#392). */
  | { state: "installing"; version: string }
  /** El instalador quedó en Descargas porque no se pudo aplicar solo (#392). */
  | { state: "downloaded"; version: string; path: string }
  | { state: "ready"; version: string }
  | { state: "error"; reason?: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseUpdateStatus(value: unknown): UpdateStatus | null {
  if (!isRecord(value) || typeof value.state !== "string") return null;
  switch (value.state) {
    case "checking":
      return { state: "checking" };
    case "error":
      return typeof value.reason === "string" && value.reason
        ? { state: "error", reason: value.reason }
        : { state: "error" };
    case "none":
    case "ready":
    case "installing":
      return typeof value.version === "string"
        ? { state: value.state, version: value.version }
        : null;
    case "downloaded":
      return typeof value.version === "string" && typeof value.path === "string"
        ? { state: "downloaded", version: value.version, path: value.path }
        : null;
    case "available":
      if (typeof value.version !== "string") return null;
      return {
        state: "available",
        version: value.version,
        action: value.action === "auto" ? "auto" : "manual",
      };
    case "downloading":
      return typeof value.percent === "number" && Number.isFinite(value.percent)
        ? { state: "downloading", percent: value.percent }
        : null;
    default:
      return null;
  }
}

/** Lo que el aviso de la barra lateral necesita saber, sin copy. */
export type UpdateNotice =
  | { kind: "available" | "ready" | "installing" | "downloaded"; version: string }
  | { kind: "downloading"; percent: number };

/**
 * Aviso fuera de Ajustes (#383): el chequeo de arranque llegaba cuando la
 * tarjeta de Ajustes no estaba montada y nadie se enteraba. Merece aviso una
 * versión disponible y todo lo que sigue hasta instalarla (#392); buscar,
 * estar al día o fallar no interrumpen.
 */
export function updateNoticeOf(status: UpdateStatus | null): UpdateNotice | null {
  switch (status?.state) {
    case "available":
    case "ready":
    case "installing":
    case "downloaded":
      return { kind: status.state, version: status.version };
    case "downloading":
      return { kind: "downloading", percent: Math.round(status.percent) };
    default:
      return null;
  }
}

/** Estados en los que pulsar no haría nada útil: los botones se apagan. */
export function isUpdateBusy(status: UpdateStatus | null): boolean {
  return status?.state === "checking" || status?.state === "downloading" || status?.state === "installing";
}
