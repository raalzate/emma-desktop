/**
 * H2 — tarjeta de repaso en modo audio: Listen → Write → Read aloud en una
 * sola vista. El texto objetivo NO está en el DOM hasta enviar el dictado
 * (FR-012); el A/B expone referencia e intento (FR-014).
 * Se prueba la vista pura por paso (renderToStaticMarkup) con adaptadores falsos.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AudioRecallCard,
  AudioRecallView,
  handleDictationKey,
  type AudioRecallViewState,
  type ClipPlayer,
  type ClipRecorder,
} from "@/components/practice/audio-recall-card";
import type { SrsCard } from "@/domain/srs/srs-card";

const OBJETIVO = "She goes to school every morning";

const card = { id: "audio-abc", kind: "audio-recall", front: "Listen and write what you hear.", back: OBJETIVO } as SrsCard;

const noop = () => {};
const player: ClipPlayer = { play: noop, stop: noop };
const recorder: ClipRecorder = {
  start: async () => {},
  stop: async () => ({ url: "blob:intento" }),
};

const base: AudioRecallViewState = {
  step: "listen",
  rate: 1,
  typed: "",
  result: null,
  recording: false,
  attemptUrl: null,
  error: null,
};

function vista(state: Partial<AudioRecallViewState> = {}, extra: { clipUrl?: string | null } = {}): string {
  return renderToStaticMarkup(
    <AudioRecallView
      card={card}
      clipUrl={extra.clipUrl === undefined ? "file:///clip.webm" : extra.clipUrl}
      state={{ ...base, ...state }}
      handlers={{
        onReplay: noop,
        onRate: noop,
        onGoWrite: noop,
        onTyped: noop,
        onSubmit: noop,
        onGoRead: noop,
        onRecord: noop,
        onStopRecord: noop,
        onPlayReference: noop,
        onPlayAttempt: noop,
        onFinish: noop,
      }}
    />,
  );
}

describe("AudioRecallCard — volver a escuchar en Write", () => {
  it("con clip, el paso Write ofrece «Listen again» sin mostrar el texto objetivo", () => {
    const html = vista({ step: "write" });
    expect(html).toContain("Listen again");
    expect(html).not.toContain(OBJETIVO);
  });
  it("sin clip (modo texto) no hay botón de escuchar", () => {
    expect(vista({ step: "write" }, { clipUrl: null })).not.toContain("Listen again");
  });
});

describe("AudioRecallCard — stepper", () => {
  it("muestra los tres pasos en la misma vista y marca el actual con aria-current", () => {
    const html = vista({ step: "write" });
    for (const paso of ["Listen", "Write", "Read aloud"]) expect(html).toContain(paso);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="step"[^>]*><span[^>]*>\d\.<\/span><span>Write/);
  });

  it("anuncia el progreso en una región aria-live polite", () => {
    expect(vista()).toMatch(/aria-live="polite"/);
    expect(vista({ step: "write" })).toContain("Step 2 of 3");
  });
});

describe("AudioRecallCard — paso Listen", () => {
  it("ofrece reproducir, repetir y velocidad 1x / 0.75x", () => {
    const html = vista({ step: "listen" });
    expect(html).toContain("Play again");
    expect(html).toContain("1x");
    expect(html).toContain("0.75x");
  });

  it("la velocidad activa queda marcada con aria-pressed", () => {
    expect(vista({ rate: 0.75 })).toMatch(/aria-pressed="true"[^>]*>[^<]*0\.75x|0\.75x[^]*?aria-pressed="true"/);
  });

  it("el texto objetivo no está en el DOM", () => {
    expect(vista({ step: "listen" })).not.toContain(OBJETIVO);
  });
});

describe("AudioRecallCard — paso Write", () => {
  it("antes de enviar no hay texto objetivo ni en el DOM ni en atributos", () => {
    const html = vista({ step: "write", typed: "she go to school" });
    expect(html).not.toContain(OBJETIVO);
    expect(html).not.toContain("goes to school");
    expect(html).toContain('aria-label="Your dictation"');
  });

  it("enviar queda deshabilitado con el campo vacío", () => {
    expect(vista({ step: "write", typed: "  " })).toMatch(/<button[^>]*disabled=""[^>]*>\s*Check/);
  });

  it("tras enviar con error muestra el texto objetivo, el diff y el veredicto en texto", () => {
    const html = vista({ step: "write", typed: "she go to school", result: { verdict: "wrong", expected: OBJETIVO } });
    expect(html).toContain("goes");
    expect(html).toContain("Not yet");
    expect(html).toContain("rounded bg-scaffold-hard-bg");
    expect(html).toContain("Read aloud");
  });

  it("tras acertar anuncia Correct", () => {
    const html = vista({ step: "write", typed: OBJETIVO, result: { verdict: "correct", expected: OBJETIVO } });
    expect(html).toContain("Correct");
    expect(html).toContain(OBJETIVO);
  });

  it("casi correcto anuncia Almost", () => {
    const html = vista({ step: "write", typed: "She goes to schol every morning", result: { verdict: "near", expected: OBJETIVO } });
    expect(html).toContain("Almost");
  });
});

describe("AudioRecallCard — paso Read aloud", () => {
  const result = { verdict: "correct" as const, expected: OBJETIVO };

  it("muestra el texto a leer y el botón de grabar", () => {
    const html = vista({ step: "read", result });
    expect(html).toContain(OBJETIVO);
    expect(html).toContain("Record");
  });

  it("mientras graba ofrece detener", () => {
    expect(vista({ step: "read", result, recording: true })).toContain("Stop");
  });

  it("sin intento no hay reproductor A/B de tu voz; con intento expone Reference y You", () => {
    const sin = vista({ step: "read", result });
    expect(sin).not.toContain("Play you");
    const con = vista({ step: "read", result, attemptUrl: "blob:intento" });
    expect(con).toContain("Play reference");
    expect(con).toContain("Play you");
  });

  it("permite terminar y calificar", () => {
    expect(vista({ step: "read", result })).toContain("Finish");
  });
});

describe("AudioRecallCard — accesibilidad y copy", () => {
  const estados: Partial<AudioRecallViewState>[] = [
    { step: "listen" },
    { step: "write", typed: "x" },
    { step: "write", typed: "x", result: { verdict: "wrong", expected: OBJETIVO } },
    { step: "read", result: { verdict: "correct", expected: OBJETIVO } },
    { step: "read", result: { verdict: "correct", expected: OBJETIVO }, recording: true, attemptUrl: "blob:x" },
  ];

  it("todo botón tiene title y aria-label en español", () => {
    for (const e of estados) {
      const botones = [...vista(e).matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
      expect(botones.length).toBeGreaterThan(0);
      for (const b of botones) {
        expect(b, b).toMatch(/title="[^"]+"/);
        expect(b, b).toMatch(/aria-label="[^"]+"/);
      }
    }
  });

  it("los tooltips están en español", () => {
    const titulos = [...vista({ step: "listen" }).matchAll(/title="([^"]+)"/g)].map((m) => m[1]);
    expect(titulos.some((t) => /[áéíóúñ]|Reproduce|Vuelve|Pasa|Velocidad/.test(t))).toBe(true);
  });
});

describe("AudioRecallCard — degradado sin clip", () => {
  it("sin clip muestra la consigna de texto con pista y salta Listen", () => {
    const html = vista({ step: "write" }, { clipUrl: null });
    expect(html).toContain("Write this sentence from memory");
    expect(html).toContain("S__ g___ t_ s_____ e____ m______");
    expect(html).not.toContain(OBJETIVO);
    expect(html).not.toContain("Play again");
  });

  it("sin clip el stepper sólo tiene Write y Read aloud", () => {
    const html = vista({ step: "write" }, { clipUrl: null });
    expect(html).not.toContain(">Listen<");
    expect(html).toContain("Step 1 of 2");
  });
});

describe("AudioRecallCard — contenedor", () => {
  it("el contenedor arranca en Listen con clip y en Write sin él", () => {
    const con = renderToStaticMarkup(<AudioRecallCard card={card} clipUrl="file:///c.webm" player={player} recorder={recorder} onGrade={noop} />);
    expect(con).toContain("Play again");
    expect(con).not.toContain(OBJETIVO);
    const sin = renderToStaticMarkup(<AudioRecallCard card={card} clipUrl={null} player={player} recorder={recorder} onGrade={noop} />);
    expect(sin).toContain("Write this sentence from memory");
  });
});

describe("AudioRecallView — micrófono y anuncios (hallazgos 5 y 18)", () => {
  it("un error de grabación se muestra como alerta en inglés con cómo dar permiso", () => {
    const html = vista({ step: "read", result: { verdict: "correct", expected: OBJETIVO }, error: "The microphone isn't available. Allow microphone access for EMMA in your system settings, then try again." });
    expect(html).toMatch(/role="alert"[^>]*>[^<]*microphone isn&#x27;t available/);
    expect(html).toContain("Allow microphone access");
  });

  it("sin error no hay alerta", () => {
    expect(vista({ step: "read", result: { verdict: "correct", expected: OBJETIVO } })).not.toContain('role="alert"');
  });

  it("anuncia en una región aria-live que está grabando y que la grabación quedó lista", () => {
    const leyendo = { step: "read", result: { verdict: "correct", expected: OBJETIVO } } as const;
    expect(vista({ ...leyendo, recording: true })).toMatch(/aria-live="polite"[^>]*>Recording…/);
    expect(vista({ ...leyendo, attemptUrl: "blob:x" })).toMatch(/aria-live="polite"[^>]*>Recording ready/);
  });

  it("sin clip de referencia (borrado) no ofrece «Play reference»", () => {
    const leyendo = { step: "read", result: { verdict: "correct", expected: OBJETIVO } } as const;
    expect(vista(leyendo, { clipUrl: null })).not.toContain("Play reference");
    expect(vista(leyendo)).toContain("Play reference");
  });
});

describe("AudioRecallView — operación por teclado (hallazgo 18)", () => {
  const pasos: Array<Partial<AudioRecallViewState>> = [
    { step: "listen" },
    { step: "write" },
    { step: "write", typed: "x", result: { verdict: "wrong", expected: OBJETIVO } },
    { step: "read", result: { verdict: "wrong", expected: OBJETIVO } },
  ];

  it("en cada paso todo lo interactivo es un control nativo alcanzable con Tab (sin tabindex positivo ni div clicables)", () => {
    for (const estado of pasos) {
      const html = vista(estado);
      expect(html).not.toMatch(/tabindex="[1-9]/i);
      expect(html).not.toMatch(/<(div|span|p|li)\b[^>]*onclick/i);
      expect(html).toMatch(/<(button|input)\b/);
    }
  });

  it("el avance Listen → Write → Read aloud tiene un botón nativo por paso", () => {
    expect(vista({ step: "listen" })).toMatch(/<button[^>]*aria-label="Continue to write"/);
    expect(vista({ step: "write", typed: "x" })).toMatch(/<button[^>]*aria-label="Check dictation"/);
    expect(vista({ step: "write", typed: "x", result: { verdict: "correct", expected: OBJETIVO } })).toMatch(/<button[^>]*aria-label="Go to read aloud"/);
    expect(vista({ step: "read", result: { verdict: "correct", expected: OBJETIVO } })).toMatch(/<button[^>]*aria-label="Record your reading"/);
  });

  it("Enter en el dictado lo comprueba (como promete el placeholder); otras teclas no", () => {
    let enviados = 0;
    let prevenidos = 0;
    handleDictationKey({ key: "Enter", preventDefault: () => prevenidos++ }, () => enviados++);
    handleDictationKey({ key: "a", preventDefault: () => prevenidos++ }, () => enviados++);
    expect(enviados).toBe(1);
    expect(prevenidos).toBe(1);
  });
});
