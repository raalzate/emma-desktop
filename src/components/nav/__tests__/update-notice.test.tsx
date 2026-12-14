/**
 * #383 — el aviso de versión nueva se ve fuera de Ajustes y lleva a Ajustes.
 */

import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { UpdateStatus } from "@/domain/updates/update-status";

let mockStatus: UpdateStatus | null = null;
vi.mock("@/components/settings/use-update-status", () => ({
  useUpdateStatus: () => mockStatus,
}));

async function render(status: UpdateStatus | null): Promise<string> {
  mockStatus = status;
  const { UpdateNotice } = await import("@/components/nav/update-notice");
  return renderToStaticMarkup(createElement(UpdateNotice));
}

describe("UpdateNotice", () => {
  it("con una versión disponible, avisa en inglés y abre la pestaña System de Ajustes", async () => {
    const html = await render({ state: "available", version: "0.13.2", action: "manual" });
    expect(html).toContain("EMMA 0.13.2 is available");
    // La tarjeta Updates vive en System: sin la pestaña, Ajustes abre en «Emma (tutor)».
    expect(html).toMatch(/href="\/settings\/?\?tab=system"/);
    expect(html).toContain('title="Hay una versión nueva de EMMA (0.13.2)');
  });

  it("con la descarga lista, invita a instalar", async () => {
    expect(await render({ state: "ready", version: "0.13.2" })).toContain("EMMA 0.13.2 ready to install");
  });

  // #392: la descarga se pide en Ajustes pero puede seguirse desde cualquier vista.
  it("acompaña la descarga, la instalación y el instalador que quedó en Descargas", async () => {
    expect(await render({ state: "downloading", percent: 41 })).toContain("Downloading update… 41%");
    expect(await render({ state: "installing", version: "0.14.0" })).toContain("Installing EMMA 0.14.0…");
    const html = await render({ state: "downloaded", version: "0.14.0", path: "/x.dmg" });
    expect(html).toContain("EMMA 0.14.0 is in Downloads");
    expect(html).toMatch(/title="[^"]*Descargas[^"]*"/);
  });

  it("al día o sin estado, no muestra nada", async () => {
    expect(await render({ state: "none", version: "0.13.2" })).toBe("");
    expect(await render(null)).toBe("");
  });
});
