/**
 * Ajustes → Updates (#392): pulsar «Update» es la única decisión; la tarjeta
 * dice qué va a pasar en cada estado y deja apagar la búsqueda al arrancar.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { UpdatesCardView, type UpdatesCardViewProps } from "@/components/settings/updates-card";
import type { UpdateStatus } from "@/domain/updates/update-status";

const noop = () => {};
const base: UpdatesCardViewProps = {
  desktop: true,
  version: "0.13.6",
  status: null,
  autoCheck: true,
  lastCheck: "Never checked for updates.",
  onCheck: noop,
  onUpdate: noop,
  onOpenDownloads: noop,
  onReveal: noop,
  onRestart: noop,
  onToggleAutoCheck: noop,
};

const render = (status: UpdateStatus | null, extra: Partial<UpdatesCardViewProps> = {}) =>
  renderToStaticMarkup(<UpdatesCardView {...base} {...extra} status={status} />);

const button = (html: string, text: string) =>
  (html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? []).find((b) => b.includes(text)) ?? "";

describe("UpdatesCardView", () => {
  it("avisa que actualizar cierra y reabre la app, y muestra la versión instalada", () => {
    const html = render(null);
    expect(html).toContain("Installed version: 0.13.6.");
    expect(html).toMatch(/closes, installs it and reopens/);
  });

  it("con versión disponible ofrece un solo botón: Update to vX", () => {
    const html = render({ state: "available", version: "0.14.0", action: "auto" });
    expect(button(html, "Update to v0.14.0")).not.toBe("");
    expect(html).not.toContain("Open downloads");
  });

  it("en una plataforma sin instalación propia, lleva a la página de descargas", () => {
    const html = render({ state: "available", version: "0.14.0", action: "manual" });
    expect(button(html, "Open downloads (v0.14.0)")).not.toBe("");
    expect(html).not.toContain("Update to v0.14.0");
  });

  it("descargando: muestra el porcentaje y apaga la búsqueda", () => {
    const html = render({ state: "downloading", percent: 41 });
    expect(html).toContain("Downloading… 41%");
    expect(button(html, "Check for updates")).toMatch(/disabled/);
  });

  it("instalando: lo dice y no deja pulsar nada", () => {
    const html = render({ state: "installing", version: "0.14.0" });
    expect(html).toContain("Installing v0.14.0");
    expect(button(html, "Check for updates")).toMatch(/disabled/);
  });

  it("si quedó en Descargas, ofrece mostrarla", () => {
    const html = render({ state: "downloaded", version: "0.14.0", path: "/Users/a/Downloads/EMMA.dmg" });
    expect(button(html, "Show in Downloads")).not.toBe("");
    expect(html).toContain("v0.14.0 is in your Downloads folder");
  });

  it("si el reinicio automático no pudo, ofrece reiniciar", () => {
    expect(button(render({ state: "ready", version: "0.14.0" }), "Restart and update")).not.toBe("");
  });

  it("un error dice el motivo cuando lo hay", () => {
    expect(render({ state: "error", reason: "The downloaded installer failed its checksum." })).toContain(
      "The downloaded installer failed its checksum.",
    );
    expect(render({ state: "error" })).toContain("Could not check");
  });

  it("deja apagar la búsqueda al arrancar y muestra la última comprobación", () => {
    const html = render(null, { autoCheck: false, lastCheck: "Last checked: Dec 14 — up to date." });
    expect(html).toContain("Check for updates when the app opens");
    expect(html).toMatch(/aria-checked="false"/);
    expect(html).toContain("Last checked: Dec 14 — up to date.");
  });

  it("fuera de la app de escritorio todo queda apagado", () => {
    const html = render(null, { desktop: false });
    expect(html).toContain("Only available in the desktop app.");
    expect(button(html, "Check for updates")).toMatch(/disabled/);
  });

  it("todo botón lleva tooltip", () => {
    for (const status of [
      { state: "available", version: "0.14.0", action: "auto" },
      { state: "downloaded", version: "0.14.0", path: "/x" },
      { state: "ready", version: "0.14.0" },
    ] as UpdateStatus[]) {
      for (const b of render(status).match(/<button[^>]*>/g) ?? []) expect(b).toMatch(/title="/);
    }
  });
});
