/**
 * Política de actualización (dominio puro, spec #137 FR-001/FR-005/FR-008).
 *
 * La decisión de QUÉ ofrecer ante una versión nueva y CÓMO instalarla vive
 * aquí, sin IO: el main sólo ejecuta lo decidido. La restricción que gobierna
 * todo: en macOS la firma es ad-hoc y Squirrel.Mac se niega a aplicar updates
 * sin firma válida. Ahí la app no usa Squirrel: baja el `.dmg` y recambia su
 * propio bundle (#392). Cuando exista firma real, basta `signed: true` para
 * que Mac pase al updater sin reescribir nada.
 *
 * Lo que llega del feed es entrada externa: una versión malformada se trata
 * como "no hay update" (guarda, jamás excepción).
 */

/** Semver simple x.y.z — lo único que produce release-build.yml. */
const SEMVER = /^\d+\.\d+\.\d+$/;

export function isValidVersion(version: unknown): version is string {
  return typeof version === "string" && SEMVER.test(version);
}

/** Negativo si a<b, 0 si iguales, positivo si a>b. Requiere versiones válidas. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/** Qué se le ofrece al usuario ante el estado del feed. */
export type UpdateAction = "auto" | "manual" | "none";

export interface UpdateContext {
  /** Versión instalada (app.getVersion()). */
  current: string;
  /** Última versión publicada según el feed. */
  latest: string;
  /** process.platform del main. */
  platform: "darwin" | "win32" | "linux";
  /** Hay firma de código real (hoy: false — la firma es ad-hoc). */
  signed: boolean;
}

/**
 * Cómo se instala en esta plataforma: `updater` (el instalador se aplica
 * solo), `bundle-swap` (macOS sin firma: la app cambia su `.app` por la del
 * `.dmg`) o `manual` (sólo queda llevar a la página de descargas).
 */
export type InstallMethod = "updater" | "bundle-swap" | "manual";

export function resolveInstallMethod(context: Pick<UpdateContext, "platform" | "signed">): InstallMethod {
  const { platform, signed } = context;
  if (platform === "win32" || platform === "linux") return "updater";
  if (platform === "darwin") return signed ? "updater" : "bundle-swap";
  return "manual";
}

export function resolveUpdateAction(context: UpdateContext): UpdateAction {
  const { current, latest } = context;
  if (!isValidVersion(current) || !isValidVersion(latest)) return "none";
  if (compareVersions(latest, current) <= 0) return "none";
  // Plataforma desconocida: avisar con descarga manual nunca rompe nada.
  return resolveInstallMethod(context) === "manual" ? "manual" : "auto";
}
