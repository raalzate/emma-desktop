"use client";

/**
 * Sello de privacidad de la barra lateral. Decía siempre «100% local», aun
 * con la IA en la nube (#396): ahora afirma sólo lo que los ajustes permiten.
 * Con la nube activa nombra al proveedor y lleva a Ajustes → Cloud AI, donde
 * se puede volver a local.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cloud, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AI_SETTINGS_EVENT, cloudScopeOf, DEFAULT_AI_SETTINGS, loadAiSettings, providerInfo,
  type AiRemoteSettings,
} from "@/lib/ai/remote-settings";

const BOX = "flex items-center gap-2 rounded-[10px] bg-background px-3 py-2.5";
const TEXT = "font-code text-[10px] uppercase tracking-wide text-muted-foreground";

/** Sólo presentación: los ajustes entran por props. */
export function PrivacySealView({ settings, className }: { settings: AiRemoteSettings; className?: string }) {
  const scope = cloudScopeOf(settings);
  if (scope === "none") {
    return (
      <div className={cn(BOX, className)}>
        <ShieldCheck className="h-4 w-4 shrink-0 text-scaffold-easy" aria-hidden />
        <span className={TEXT}>100% local · your data stays on your device</span>
      </div>
    );
  }
  const provider = providerInfo(settings.provider).label;
  return (
    <Link
      href="/settings/?tab=remote"
      title={
        scope === "all"
          ? "La IA en la nube está activa: tus conversaciones se envían al proveedor elegido. Cámbialo en Ajustes"
          : "Parte de tus conversaciones se envía a la nube; el resto se queda en tu equipo. Cámbialo en Ajustes"
      }
      className={cn(BOX, "hover:bg-secondary", className)}
    >
      <Cloud className="h-4 w-4 shrink-0 text-accent" aria-hidden />
      <span className={TEXT}>
        {scope === "all"
          ? `Cloud AI on · conversations go to ${provider}`
          : `Cloud AI in part · some conversations go to ${provider}`}
      </span>
    </Link>
  );
}

export function PrivacySeal({ className }: { className?: string }) {
  // En el servidor no hay ajustes: se parte del default y se lee al montar.
  const [settings, setSettings] = useState<AiRemoteSettings>(DEFAULT_AI_SETTINGS);

  useEffect(() => {
    const read = () => setSettings(loadAiSettings());
    read();
    window.addEventListener(AI_SETTINGS_EVENT, read);
    return () => window.removeEventListener(AI_SETTINGS_EVENT, read);
  }, []);

  return <PrivacySealView settings={settings} className={className} />;
}
