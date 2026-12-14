/**
 * #396: el sello de la barra lateral decía «100% local» aunque la IA
 * estuviera en la nube. Ahora afirma sólo lo que la configuración permite.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivacySealView } from "@/components/nav/privacy-seal";
import { DEFAULT_AI_SETTINGS } from "@/lib/ai/remote-settings";

const render = (settings = DEFAULT_AI_SETTINGS) => renderToStaticMarkup(<PrivacySealView settings={settings} />);

describe("PrivacySealView", () => {
  it("en modo local afirma que todo queda en el equipo", () => {
    const html = render();
    expect(html).toContain("100% local · your data stays on your device");
    expect(html).not.toContain("<a");
  });

  it("en modo remoto no dice «local»: nombra al proveedor y lleva a Cloud AI", () => {
    const html = render({ ...DEFAULT_AI_SETTINGS, mode: "remote", provider: "openrouter" });
    expect(html).not.toMatch(/100% local/i);
    expect(html).toContain("Cloud AI on · conversations go to OpenRouter");
    expect(html).toMatch(/href="\/settings\/?\?tab=remote"/);
    expect(html).toMatch(/title="[^"]*nube[^"]*"/);
  });

  it("en híbrido o con respuestas en la nube dice que sale una parte", () => {
    for (const settings of [
      { ...DEFAULT_AI_SETTINGS, mode: "hybrid" as const },
      { ...DEFAULT_AI_SETTINGS, replyInCloud: true },
    ]) {
      const html = render(settings);
      expect(html).not.toMatch(/100% local/i);
      expect(html).toContain("Cloud AI in part · some conversations go to Google Gemini");
    }
  });
});
