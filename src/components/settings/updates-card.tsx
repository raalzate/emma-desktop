"use client";

/**
 * Ajustes → «Updates» (spec #137 FR-006, #392). El estado llega del main por
 * `update-status`, validado con la guarda de dominio. Pulsar «Update» es la
 * única decisión: la app descarga la versión nueva, se cierra, la instala y
 * vuelve a abrirse (en macOS recambiando su propio bundle). Lo que queda son
 * salidas de emergencia: reiniciar a mano, o terminar desde Descargas.
 * Fuera de Electron (SSR/web) la tarjeta se muestra deshabilitada.
 */

import { useCallback, useEffect, useState } from "react";
import { Download, ExternalLink, FolderOpen, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { isUpdateBusy, type UpdateStatus } from "@/domain/updates/update-status";
import {
  DEFAULT_UPDATE_PREFS, describeLastCheck, parseUpdatePrefs, type UpdatePrefs,
} from "@/domain/updates/update-prefs";
import { getEmmaApi } from "./emma-api";
import { useUpdateStatus } from "./use-update-status";

export interface UpdatesCardViewProps {
  /** Hay puente con el main (app de escritorio). */
  desktop: boolean;
  version: string;
  status: UpdateStatus | null;
  autoCheck: boolean;
  /** Línea ya redactada con la última comprobación. */
  lastCheck: string;
  onCheck: () => void;
  onUpdate: () => void;
  onOpenDownloads: () => void;
  onReveal: () => void;
  onRestart: () => void;
  onToggleAutoCheck: (value: boolean) => void;
}

function statusLine(desktop: boolean, status: UpdateStatus | null): string {
  if (!desktop) return "Only available in the desktop app.";
  switch (status?.state) {
    case "checking":
      return "Checking for updates…";
    case "none":
      return "You're up to date.";
    case "available":
      return status.action === "auto"
        ? `A new version (v${status.version}) is out.`
        : `A new version (v${status.version}) is out. Download it from the release page.`;
    case "downloading":
      return `Downloading… ${Math.round(status.percent)}%`;
    case "installing":
      return `Installing v${status.version}: EMMA will close and reopen in a moment.`;
    case "downloaded":
      return `v${status.version} is in your Downloads folder: open it and drag EMMA to Applications to finish.`;
    case "ready":
      return `v${status.version} downloaded: it installs when the app restarts.`;
    case "error":
      return status.reason ?? "Could not check (offline?). The app keeps working as usual.";
    default:
      return "Nothing new for now.";
  }
}

/** Sólo presentación: todo entra por props, así se prueba sin el main. */
export function UpdatesCardView(p: UpdatesCardViewProps) {
  const { status } = p;
  const busy = isUpdateBusy(status);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Updates</CardTitle>
        <CardDescription>
          {p.version ? `Installed version: ${p.version}.` : "Installed version: n/a."}{" "}
          When you update, EMMA downloads the new version, closes, installs it and reopens
          by itself — finish your conversation first.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-3">
          <Checkbox
            id="updates-auto-check"
            checked={p.autoCheck}
            disabled={!p.desktop}
            onCheckedChange={(v) => p.onToggleAutoCheck(v === true)}
            title="Apagado, EMMA no consulta la red al arrancar; puedes buscar a mano cuando quieras"
          />
          <div className="space-y-1">
            <Label htmlFor="updates-auto-check">Check for updates when the app opens</Label>
            <p className="text-xs text-muted-foreground">{p.lastCheck}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1"
            title="Consulta si hay una versión nueva de EMMA"
            disabled={!p.desktop || busy}
            onClick={p.onCheck}
          >
            {status?.state === "checking" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Check for updates
          </Button>

          {status?.state === "available" && status.action === "auto" && (
            <Button size="sm" className="gap-1" title="Descarga la versión nueva, cierra EMMA, la instala y la vuelve a abrir" onClick={p.onUpdate}>
              <Download className="h-4 w-4" /> Update to v{status.version}
            </Button>
          )}
          {status?.state === "available" && status.action === "manual" && (
            <Button size="sm" className="gap-1" title="Abre la página de descargas en el navegador para instalar a mano" onClick={p.onOpenDownloads}>
              <ExternalLink className="h-4 w-4" /> Open downloads (v{status.version})
            </Button>
          )}
          {status?.state === "downloaded" && (
            <Button size="sm" className="gap-1" title="Muestra el instalador descargado en tu carpeta de Descargas" onClick={p.onReveal}>
              <FolderOpen className="h-4 w-4" /> Show in Downloads
            </Button>
          )}
          {status?.state === "ready" && (
            <Button size="sm" className="gap-1" title="Cierra EMMA e instala la versión descargada" onClick={p.onRestart}>
              <RotateCcw className="h-4 w-4" /> Restart and update
            </Button>
          )}
        </div>

        <p className={status?.state === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {statusLine(p.desktop, status)}
        </p>
      </CardContent>
    </Card>
  );
}

const formatDate = (date: Date) => date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

export function UpdatesCard() {
  const api = getEmmaApi();
  const [version, setVersion] = useState<string>("");
  const [prefs, setPrefs] = useState<UpdatePrefs>(DEFAULT_UPDATE_PREFS);
  // Último estado del main + eventos en vivo, validados (#383).
  const status = useUpdateStatus();

  useEffect(() => {
    if (!api) return;
    void api.updatesCurrentVersion().then(setVersion).catch(() => {});
  }, [api]);

  // Cada búsqueda terminada cambia la última comprobación: se relee del main.
  const settled = status?.state === "none" || status?.state === "available" || status?.state === "error";
  useEffect(() => {
    if (!api?.updatesPrefsGet) return;
    void api.updatesPrefsGet().then((raw) => setPrefs(parseUpdatePrefs(raw))).catch(() => {});
  }, [api, settled, status?.state]);

  const toggleAutoCheck = useCallback(
    (autoCheck: boolean) => {
      setPrefs((current) => ({ ...current, autoCheck }));
      void api?.updatesPrefsSet?.(autoCheck).then((raw) => setPrefs(parseUpdatePrefs(raw))).catch(() => {});
    },
    [api],
  );

  return (
    <UpdatesCardView
      desktop={!!api}
      version={version}
      status={status}
      autoCheck={prefs.autoCheck}
      lastCheck={describeLastCheck(prefs.lastCheck, formatDate)}
      onCheck={() => void api?.updatesCheck()}
      onUpdate={() => void api?.updatesDownload()}
      onOpenDownloads={() => void api?.updatesOpenDownload()}
      onReveal={() => void api?.updatesReveal?.()}
      onRestart={() => void api?.updatesInstall()}
      onToggleAutoCheck={toggleAutoCheck}
    />
  );
}
