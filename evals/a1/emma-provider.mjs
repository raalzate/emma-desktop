/**
 * Provider de promptfoo: un turno de escena de EMMA para un aprendiz de un
 * nivel CEFR (A1 por defecto; `config.level` lo fijan `evals/a2/`, `evals/b1/`, `evals/b2/` y `evals/c1/`).
 *
 * Arma el system con `buildSimulationPrompt` (nivel del aprendiz) y corre el caso de uso
 * real `runChatTurn` — limpieza, guardias y reintentos incluidos — con un
 * `LlmGenerate` inyectado que habla con cualquier endpoint compatible con la
 * API de chat de OpenAI (Ollama, OpenAI, Gemini, LM Studio).
 *
 * Variables de entorno:
 *   EMMA_EVAL_BASE_URL  (def. http://localhost:11434/v1 — Ollama)
 *   EMMA_EVAL_MODEL     (def. gemma3n:e4b)
 *   EMMA_EVAL_API_KEY   (opcional; Ollama no la pide)
 * Con EMMA_EVAL_BASE_URL=anthropic usa Claude con el SDK oficial (lee
 * ANTHROPIC_API_KEY; modelo por defecto claude-opus-5).
 * Con EMMA_EVAL_BASE_URL=claude-code usa `claude -p` con la sesión de Claude
 * Code del usuario, sin API key (modelo por defecto sonnet; ver claude-code.mjs).
 * Con EMMA_EVAL_BASE_URL=fixture el "modelo" devuelve `vars.fixture`: sirve
 * para probar el cableado y las aserciones sin red.
 */

import Anthropic from "@anthropic-ai/sdk";

import { claudeCode } from "./claude-code.mjs";

import {
  buildSimulationPrompt,
  checkA1Reply,
  checkA2Reply,
  checkB1Reply,
  checkB2Reply,
  checkC1Reply,
  DEFAULT_CHAT_SETTINGS,
  emptyProfile,
  getScenario,
  kickoffCue,
  plainWordingFor,
  runChatTurn,
  styleRetryNudge,
} from "./.build/emma-lib.mjs";

const CHECKS = { A1: checkA1Reply, A2: checkA2Reply, B1: checkB1Reply, B2: checkB2Reply, C1: checkC1Reply };
const LEARNER = { name: "Laura", role: "Junior developer", techStack: "Java, Spring" };

const DEFAULT_MODELS = { anthropic: "claude-opus-5", "claude-code": "sonnet" };

function config() {
  const baseUrl = process.env.EMMA_EVAL_BASE_URL ?? "http://localhost:11434/v1";
  const defaultModel = DEFAULT_MODELS[baseUrl] ?? "gemma3n:e4b";
  return {
    baseUrl,
    model: process.env.EMMA_EVAL_MODEL ?? defaultModel,
    apiKey: process.env.EMMA_EVAL_API_KEY ?? "",
  };
}

function learnerProfile(level) {
  return { ...emptyProfile("eval"), ...LEARNER, englishLevel: level, onboardingState: "completed" };
}

/** Adaptador del puerto LlmGenerate sobre /chat/completions. */
function httpLlm({ baseUrl, model, apiKey }) {
  return async ({ prompt, system, maxTokens }) => {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        messages: [
          ...(system ? [{ role: "system", content: system }] : []),
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? "";
  };
}

/**
 * Adaptador del puerto LlmGenerate sobre la API de Messages de Anthropic.
 * El pensamiento adaptativo consume del mismo max_tokens: se da holgura y se
 * baja el effort (una línea de diálogo no necesita razonar). Haiku 4.5 no
 * acepta effort.
 */
function anthropicLlm({ model }) {
  const client = new Anthropic();
  return async ({ prompt, system }) => {
    const response = await client.messages.create({
      model,
      max_tokens: 16000,
      ...(model.includes("haiku") ? {} : { output_config: { effort: "low" } }),
      ...(system ? { system } : {}),
      messages: [{ role: "user", content: prompt }],
    });
    if (response.stop_reason === "refusal") throw new Error("Claude rechazó el turno (refusal)");
    return response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
  };
}

function llmFor(cfg, vars) {
  if (cfg.baseUrl === "fixture") return fixtureLlm(vars);
  if (cfg.baseUrl === "anthropic") return anthropicLlm(cfg);
  if (cfg.baseUrl === "claude-code") return ({ prompt, system }) => claudeCode({ model: cfg.model, system, prompt });
  return httpLlm(cfg);
}

function fixtureLlm(vars) {
  return async () => String(vars.fixture ?? "");
}

export default class EmmaLevelProvider {
  constructor(options) {
    const level = String(options?.config?.level ?? "A1");
    if (!CHECKS[level]) throw new Error(`nivel sin verificador: ${level} (válidos: ${Object.keys(CHECKS).join(", ")})`);
    this.level = level;
  }

  id() {
    const { baseUrl, model } = config();
    const tag = `emma-${this.level.toLowerCase()}`;
    return baseUrl === "fixture" ? `${tag}:fixture` : `${tag}:${model}`;
  }

  async callApi(prompt, context) {
    const vars = context?.vars ?? {};
    const scenario = getScenario(String(vars.scenario ?? "daily_standup"));
    if (!scenario) return { error: `escenario desconocido: ${vars.scenario}` };
    const cfg = config();
    const llm = llmFor(cfg, vars);
    const system = buildSimulationPrompt({
      scenario,
      settings: DEFAULT_CHAT_SETTINGS,
      profile: learnerProfile(this.level),
      level: this.level,
    });
    const history = Array.isArray(vars.history) ? vars.history : [];
    // Sin historial el turno es la apertura: el aprendiz no habla, la escena arranca.
    const userMessage = history.length === 0 && !prompt.trim() ? kickoffCue(LEARNER.name) : prompt;
    try {
      // Igual que la app: los niveles iniciales pasan por la redacción llana (#402) y todos por el reintento de estilo (#405).
      const rewriteReply = (r) => plainWordingFor(this.level, r);
      const styleRetry = (r) => styleRetryNudge(this.level, r);
      const output = await runChatTurn({ llm, system, history, userMessage, rewriteReply, styleRetry, learnerLevel: this.level });
      return { output, metadata: { style: CHECKS[this.level](output) } };
    } catch (err) {
      return { error: String(err?.message ?? err) };
    }
  }
}
