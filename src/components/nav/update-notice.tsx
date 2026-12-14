"use client";

/**
 * Aviso de versión nueva en la barra lateral (#383). El chequeo de arranque
 * sólo lo veía quien tuviera Ajustes abierto en ese momento; ahora queda
 * visible en toda la app y lleva a Ajustes, donde se pulsa «Update». También
 * acompaña la descarga y la instalación (#392), que se piden en Ajustes pero
 * siguen mientras se navega.
 */

import Link from "next/link";
import { ArrowUpCircle } from "lucide-react";
import { updateNoticeOf, type UpdateNotice as Notice } from "@/domain/updates/update-status";
import { useUpdateStatus } from "@/components/settings/use-update-status";

function labelOf(notice: Notice): string {
  switch (notice.kind) {
    case "available":
      return `EMMA ${notice.version} is available`;
    case "downloading":
      return `Downloading update… ${notice.percent}%`;
    case "installing":
      return `Installing EMMA ${notice.version}…`;
    case "downloaded":
      return `EMMA ${notice.version} is in Downloads`;
    case "ready":
      return `EMMA ${notice.version} ready to install`;
  }
}

export function UpdateNotice() {
  const notice = updateNoticeOf(useUpdateStatus());
  if (!notice) return null;
  return (
    <Link
      // La tarjeta Updates vive en la pestaña System (verificado con la 0.13.3 instalada).
      href="/settings/?tab=system"
      title={
        notice.kind === "available"
          ? `Hay una versión nueva de EMMA (${notice.version}): ábrela en Ajustes para actualizar`
          : notice.kind === "ready"
            ? `La versión ${notice.version} ya está descargada: reinicia EMMA desde Ajustes para instalarla`
            : notice.kind === "downloaded"
              ? `La versión ${notice.version} quedó en tu carpeta de Descargas: ábrela para terminar de instalar`
              : notice.kind === "installing"
                ? `EMMA se va a cerrar y volver a abrir con la versión ${notice.version}`
                : "EMMA está descargando la versión nueva; al terminar se instala sola"
      }
      className="flex items-center gap-2 rounded-[10px] bg-primary-soft px-3 py-2.5 text-sm font-medium text-primary-deep hover:bg-primary-soft/80"
    >
      <ArrowUpCircle className="h-4 w-4 shrink-0" aria-hidden />
      {labelOf(notice)}
    </Link>
  );
}
