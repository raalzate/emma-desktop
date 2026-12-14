import { describe, it, expect } from "vitest";
import { buildSimulationPrompt } from "../simulation-prompt";
import type { Scenario } from "@/domain/scenarios/scenario";
import type { ChatSettings } from "@/domain/chat-settings/chat-settings";
import type { SituationVariant } from "@/domain/situations/situation-variant";
import { emptyProfile } from "@/domain/profile/user-profile";
import { WRAP_UP_CUE } from "../scene-closing";
import { maxTurnsFor } from "../simulation-session";
import { checkA1Reply } from "@/domain/cefr/a1-reply-check";

const scenario: Scenario = {
  scenarioType: "daily_standup",
  title: "Daily Standup",
  description: "Report yesterday's work, today's plan and blockers to your team.",
  category: "meetings",
  cefrRange: ["A1", "B1"],
  emmaRole: "Scrum Master",
  roleSystemPrompt: "You are the Scrum Master running the daily standup.",
  tier: "basics",
};

const settings = {} as ChatSettings;

const situation = {
  id: "daily_standup.blocker_dependency",
  scenarioType: "daily_standup",
  character: "conflict",
  cefrLevels: ["B1"],
  stackHints: [],
  retired: false,
  title: "Blocked by another team's deliverable",
  framingDescription:
    "Your work is blocked by another team. Lead the standup and state the blocker plainly.",
} as unknown as SituationVariant;

describe("buildSimulationPrompt — objetivo de escena", () => {
  it("incluye un bloque SCENE GOAL con la descripción del escenario", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/SCENE GOAL/);
    expect(prompt).toMatch(/Report yesterday's work/);
  });

  it("indica el presupuesto de turnos del escenario para dirigir el cierre", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    // El presupuesto lo DERIVA el guion: daily_standup tiene 3 objetivos de
    // checklist más apertura y cierre (ver `maxTurnsFor`), no el 8 declarado.
    expect(prompt).toContain(`About ${maxTurnsFor("daily_standup")} exchanges`);
  });

  // La ORDEN de cerrar salió del system a propósito: se repetía en cada turno
  // dentro de la directiva de escena, pagando el mismo contexto dos veces con
  // el modelo pequeño. El presupuesto queda arriba; el "cerrá ahora" llega
  // cuando de verdad toca. Esta prueba fija que no se perdió por el camino.
  it("la orden de cerrar no vive en el system: llega en la directiva del turno", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).not.toMatch(/wrap up/i);
    expect(WRAP_UP_CUE).toMatch(/wrap up|further questions/i);
  });
});

describe("buildSimulationPrompt — protopersona", () => {
  it("encarna a la protopersona del escenario (nombre propio + personalidad)", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    // daily_standup → Sofía Torres, Scrum Master del catálogo de protopersonas.
    expect(prompt).toMatch(/Sofía Torres/);
    expect(prompt).toMatch(/YOU ARE THIS PERSON/i);
  });

  it("el estilo del personaje sale del tuning de la protopersona, no de Emma", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
      personaTuning: { tone: "casual", attitude: "sarcastic", voiceStyle: "concise" },
    });
    expect(prompt).toMatch(/CHARACTER STYLE/);
    expect(prompt).toMatch(/sarcasm|sarcastic/i);
    expect(prompt).not.toMatch(/AGENT STYLE/);
  });

  it("sin tuning explícito usa el default del personaje (bloque presente)", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/CHARACTER STYLE/);
  });

  it("incluye la guarda anti-meta: jamás analizar el wording del aprendiz", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/META GUARD/);
    expect(prompt).toMatch(/never .*(analyse|analyze|comment on) (?:the learner'?s|their) wording/i);
    expect(prompt).toMatch(/\[notes\]/i);
  });
});

describe("buildSimulationPrompt — situación activa comportamental (BUG-001)", () => {
  const args = {
    scenario,
    situation,
    settings,
    profile: emptyProfile("u1"),
    level: "B1" as const,
  };

  it("declara que la misión del framing es del APRENDIZ, no de la persona", () => {
    const prompt = buildSimulationPrompt(args);
    expect(prompt).toMatch(/LEARNER'S MISSION/);
    expect(prompt).toMatch(/'you' is the LEARNER/i);
    expect(prompt).toContain("Your work is blocked by another team.");
  });

  it("separa el papel de la IA: actuar su rol y abrir espacio a la misión del aprendiz", () => {
    const prompt = buildSimulationPrompt(args);
    expect(prompt).toMatch(/YOUR PART/);
    expect(prompt).toMatch(/Sofía Torres/);
  });

  it("sin situación no emite bloque de misión del aprendiz", () => {
    const prompt = buildSimulationPrompt({ ...args, situation: null });
    expect(prompt).not.toMatch(/LEARNER'S MISSION/);
  });
});

describe("buildSimulationPrompt — hechos concretos de escena (BUG-001)", () => {
  it("exige detalles concretos y consistentes, prohibiendo meta-pasos abstractos", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/SCENE FACTS/);
    expect(prompt).toMatch(/keep them consistent/i);
    expect(prompt).toMatch(/never abstract meta-steps/i);
  });
});

describe("buildSimulationPrompt — hechos del contrato de escena (BUG-001)", () => {
  it("con sceneFacts los inyecta como guardrail fijo en lugar del bloque genérico", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
      sceneFacts:
        "Project: Claude Code integration.\nYesterday: finished the report.\nToday: demo at risk from yesterday's code review.",
    });
    expect(prompt).toMatch(/SCENE FACTS \(fixed/);
    expect(prompt).toContain("Claude Code integration");
    expect(prompt).toMatch(/never contradict/i);
    expect(prompt).not.toMatch(/invent concrete details/i);
  });

  it("sin sceneFacts conserva el bloque genérico de inventar detalles", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/invent concrete details/i);
  });
});

describe("buildSimulationPrompt — presupuesto de contexto (BUG-001)", () => {
  // El tope era 330; los estilos por nivel con topes explícitos lo llevan a ~345.
  // Medido con Gemma local el 2026-12-14 con prompts de 345 a 376 palabras: 48/48
  // (A1), 48/48 (A2) y 54/54 (B2) respuestas válidas, 0 frases de recuperación.
  it("el prompt completo (con situación) no supera 360 palabras — modelo local pequeño", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      situation,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
      goals: ["standup updates", "code review english"],
    });
    expect(prompt.split(/\s+/).length).toBeLessThanOrEqual(360);
  });

  it("incluye un ejemplo few-shot del estilo esperado (mostrar > prohibir)", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/STYLE EXAMPLE/);
    expect(prompt).toMatch(/Learner: /);
  });

  // Eval A2 (2026-12-04): con el ejemplo B1 al final, la persona A2 imitaba
  // su largo y su jerga ("unblocks", "picking up") por encima de LEVEL_STYLE.
  it.each(["A1", "A2"] as const)(
    "en %s el ejemplo few-shot es apto para el nivel (lo pasa su propio verificador)",
    (level) => {
      const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level });
      const line = prompt.match(/STYLE EXAMPLE:\n[\s\S]*?\nYou: (.+)$/m)?.[1] ?? "";
      expect(line).not.toBe("");
      expect(line).not.toMatch(/unblocks|picking up/);
      expect(checkA1Reply(line).violations).toEqual([]);
    },
  );

  it("desde B1 conserva el ejemplo profesional", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "B1" });
    expect(prompt).toContain("What are you picking up today?");
  });

  it("A2 fija un tope concreto de palabras y pide una sola pregunta", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "A2" });
    expect(prompt).toMatch(/under 15 words/i);
    expect(prompt).toMatch(/one question at a time/i);
  });

  // Batería promptfoo del 2026-12-14: A1 no tenía tope de palabras y ambos
  // niveles pegaban dos preguntas con «and» («What did you expect, and what
  // happened instead?»); Gemma local hacía lo mismo en «ask for help».
  it("A1 fija un tope concreto de palabras por oración", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "A1" });
    expect(prompt).toMatch(/under 12 words/i);
  });

  it.each(["A1", "A2"] as const)("%s prohíbe pegar dos preguntas con «and»", (level) => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level });
    expect(prompt).toMatch(/never join two questions with 'and'/i);
  });

  it("A1 pide redacción literal (falló «the login page is moving», «grab your coffee»)", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "A1" });
    expect(prompt).toMatch(/figurative/i);
  });

  // Batería B2 del 2026-12-14: registro correcto en 30/30, pero 6 turnos traían
  // oraciones de 31–36 palabras; es un turno hablado, no un párrafo.
  it("B2 fija un tope de palabras por oración sin perder el registro natural", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "B2" });
    expect(prompt).toMatch(/under 25 words/i);
    expect(prompt).toMatch(/conditionals, phrasal verbs, some idioms/i);
  });

  // Batería B1 del 2026-12-14 (primera medición, 12/30): 14 turnos pegaban dos
  // preguntas con «and» y 4 traían oraciones de 28 a 36 palabras.
  it("B1 fija un tope de palabras y pide una sola pregunta, sin perder su registro", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "B1" });
    expect(prompt).toMatch(/under 20 words/i);
    expect(prompt).toMatch(/never join two questions with 'and'/i);
    expect(prompt).toMatch(/everyday professional vocabulary/i);
  });

  // #405: en la primera batería de C1 la persona anunciaba «I'll keep it simple».
  it("C1 prohíbe simplificar y mantiene el turno hablado", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "C1" });
    expect(prompt).toMatch(/never simplify/i);
    expect(prompt).toMatch(/under 30 words/i);
  });

  // #402: Gemma local, registro A1 31/48 y A2 40/48: «got it», «hot topic»,
  // «tricky», «on your mind». Nombrar el ejemplo pesa más que prohibir en general.
  it.each(["A1", "A2"] as const)("%s nombra los coloquialismos que el modelo local usaba", (level) => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level });
    expect(prompt).toMatch(/'got it'/i);
    expect(prompt).toMatch(/'tricky'/i);
  });

  it("A1 descarta el presente perfecto", () => {
    const prompt = buildSimulationPrompt({ scenario, settings, profile: emptyProfile("u1"), level: "A1" });
    expect(prompt).toMatch(/never present perfect/i);
  });

  // Los niveles básicos cargan un LEVEL_STYLE más largo (topes explícitos): A2
  // ya medía 345 palabras desde #390, con 65/65 respuestas válidas en Gemma local.
  it.each(["A1", "A2"] as const)("%s no supera 360 palabras con situación y metas", (level) => {
    const prompt = buildSimulationPrompt({
      scenario,
      situation,
      settings,
      profile: emptyProfile("u1"),
      level,
      goals: ["standup updates", "code review english"],
    });
    expect(prompt.split(/\s+/).length).toBeLessThanOrEqual(360);
  });
});

describe("personaAnchor — ancla de personaje por turno (BUG-001)", () => {
  it("incluye nombre y rol de la protopersona y la orden de seguir en personaje", async () => {
    const { personaAnchor } = await import("../simulation-prompt");
    const anchor = personaAnchor(scenario);
    expect(anchor).toMatch(/Sofía Torres/);
    expect(anchor).toMatch(/Scrum Master/);
    expect(anchor).toMatch(/stay in character/i);
    expect(anchor).toMatch(/never .*(AI|language model)/i);
  });
});

describe("buildSimulationPrompt — foco de la unidad del libro (languageFocus)", () => {
  it("con languageFocus lo inyecta en el prompt (chunks objetivo + trampas)", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
      languageFocus: "LANGUAGE FOCUS (Unit 4: Daily standup basics)\n- No blockers.",
    });
    expect(prompt).toContain("LANGUAGE FOCUS (Unit 4: Daily standup basics)");
    expect(prompt).toContain("No blockers.");
  });

  it("sin languageFocus no añade el bloque", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).not.toMatch(/LANGUAGE FOCUS/);
  });
});

describe("buildSimulationPrompt — solo inglés (BUG-001)", () => {
  it("exige responder ENGLISH ONLY, sin otros idiomas ni escrituras", () => {
    const prompt = buildSimulationPrompt({
      scenario,
      settings,
      profile: emptyProfile("u1"),
      level: "B1",
    });
    expect(prompt).toMatch(/ENGLISH ONLY/);
    expect(prompt).toMatch(/never .*(language|script)/i);
  });
});
