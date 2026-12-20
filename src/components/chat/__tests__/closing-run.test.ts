/**
 * El cierre de la escena oculta el composer mientras se genera la lección. Si
 * la generación falla, el cierre debe deshacerse: si no, el composer quedaba
 * oculto para siempre y la escena no se podía seguir ni cerrar.
 */

import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { runClosing } from "@/components/chat/closing-run";

describe("runClosing", () => {
  it("avisa el inicio, corre el trabajo y marca el fin", async () => {
    const calls: string[] = [];
    await runClosing({
      onStart: () => calls.push("start"),
      onAbort: () => calls.push("abort"),
      onDone: () => calls.push("done"),
      work: async () => {
        calls.push("work");
      },
    });
    expect(calls).toEqual(["start", "work", "done"]);
  });

  it("si el trabajo falla, deshace el cierre y no relanza el error", async () => {
    const onAbort = vi.fn();
    const onDone = vi.fn();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      runClosing({
        onStart: () => {},
        onAbort,
        onDone,
        work: async () => {
          throw new Error("IPC caído");
        },
      }),
    ).resolves.toBeUndefined();
    expect(onAbort).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe("cableado del cierre que falla", () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

  it("finish usa runClosing y el panel reabre el composer al abortar", () => {
    expect(read("src/components/chat/use-finish-session.ts")).toMatch(/runClosing\(\{/);
    expect(read("src/components/chat/use-end-session.ts")).toMatch(/onAbort: a\.onFinishAbort/);
    expect(read("src/components/chat/chat-pane.tsx")).toMatch(/onFinishAbort: s\.endClosing/);
    expect(read("src/components/chat/use-chat-session.ts")).toMatch(/closingRef\.current = false/);
  });
});
