/**
 * «Ask EMMA» como sección de Práctica (#394): el mismo chat de apoyo de la
 * burbuja flotante, a página completa y sin la burbuja encima.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import { TutorChatSection } from "@/components/practice/tutor-chat-panel";

const ask = async () => "ok";

describe("TutorChatSection", () => {
  it("pinta el chat de apoyo sin posición flotante", () => {
    const html = renderToStaticMarkup(<TutorChatSection ask={ask} />);
    expect(html).toContain("Ask EMMA to translate or explain");
    expect(html).toContain("Read replies aloud");
    expect(html).not.toMatch(/\bfixed\b/);
  });

  it("todo botón lleva tooltip", () => {
    const html = renderToStaticMarkup(<TutorChatSection ask={ask} />);
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect(b).toMatch(/title="/);
  });

  it("la ruta /practice/chat usa la sección y apaga la burbuja", () => {
    const page = fs.readFileSync("src/app/practice/chat/page.tsx", "utf8");
    expect(page).toMatch(/<TutorChatSection/);
    expect(page).toMatch(/tutorChat="none"/);
  });
});
