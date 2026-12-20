/**
 * Guardas de concurrencia del updater (informe de verificación formal,
 * defectos 10–12). El main lleva UN trabajo a la vez: descargar o recambiar
 * la app. Mientras dura, ni una búsqueda (tampoco la del arranque) ni otra
 * descarga pueden empezar; si no, el recambio de macOS quedaba tapado por
 * «available» y se podía bajar un segundo `.dmg`. Dominio puro.
 */

export type UpdateWork = "idle" | "downloading" | "installing";

/** Una búsqueda solo en reposo: su resultado taparía el estado del trabajo en curso. */
export function canStartCheck(work: UpdateWork): boolean {
  return work === "idle";
}

/** Nunca dos descargas o recambios a la vez. */
export function canStartDownload(work: UpdateWork): boolean {
  return work === "idle";
}

/**
 * La búsqueda de arranque se decide cuando el timer dispara, no al
 * programarlo: apagar «buscar al abrir» en esos segundos la cancela.
 */
export function shouldRunStartupCheck(context: { packaged: boolean; autoCheck: boolean }): boolean {
  return context.packaged && context.autoCheck;
}
