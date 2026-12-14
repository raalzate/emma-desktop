// =============================================================================
// Ajustes de IA REMOTA (conmutador manual global).
//
// El sistema es local por defecto (LiteRT-LM). Opcionalmente el usuario puede
// activar un proveedor remoto (Gemini, OpenAI, Anthropic, DeepSeek u OpenRouter)
// y usarlo para TODO.
// Las llaves NO viven aquí: se guardan cifradas en el proceso main (safeStorage).
// Este módulo sólo maneja la preferencia (modo, proveedor, modelo) — no secretos.
// =============================================================================

// local  → todo en el modelo local.
// remote → todo en el proveedor de nube elegido.
// hybrid → local para sugerencias ligeras; nube para lo complejo o entradas grandes.
export type AiMode = "local" | "remote" | "hybrid";
export type RemoteProvider = "gemini" | "openai" | "anthropic" | "deepseek" | "openrouter";

export interface RemoteProviderInfo {
  id: RemoteProvider;
  label: string;
  /** Modelos sugeridos; el usuario puede escribir otro. */
  models: string[];
  defaultModel: string;
  /** Dónde obtener la llave (para el enlace de ayuda). */
  keysUrl: string;
}

export const REMOTE_PROVIDERS: RemoteProviderInfo[] = [
  {
    id: "gemini",
    label: "Google Gemini",
    // Medido el 2026-11-25 (#353): gemini-2.5-flash-lite y gemini-2.5-pro dan
    // 404 (retirados); el alias flash-lite-latest responde en ~1,2 s y tiene la
    // cuota gratuita más holgada, así que es el default.
    models: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash"],
    defaultModel: "gemini-flash-lite-latest",
    keysUrl: "https://aistudio.google.com/app/apikey",
  },
  {
    id: "openai",
    label: "OpenAI (GPT)",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1"],
    defaultModel: "gpt-4o-mini",
    keysUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    label: "Anthropic (Claude)",
    models: ["claude-sonnet-4-5", "claude-opus-4-1", "claude-haiku-4-5"],
    defaultModel: "claude-sonnet-4-5",
    keysUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    // Nombres vigentes al 2026-12-14 según su documentación pública (#393).
    models: ["deepseek-flash", "deepseek-v4-pro"],
    defaultModel: "deepseek-flash",
    keysUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    // `openrouter/free` enruta a un modelo gratuito: funciona con una cuenta
    // sin crédito, por eso es el default. Ids verificados contra su catálogo
    // público el 2026-12-14 (#393).
    models: [
      "openrouter/free",
      "openrouter/auto",
      "~deepseek/deepseek-flash-latest",
      "openai/gpt-5-mini",
      "meta-llama/llama-3.3-70b-instruct",
      "google/gemma-4-26b-a4b-it:free",
    ],
    defaultModel: "openrouter/free",
    keysUrl: "https://openrouter.ai/keys",
  },
];

export interface AiRemoteSettings {
  mode: AiMode;
  provider: RemoteProvider;
  /** Modelo elegido por proveedor (si falta, se usa el defaultModel). */
  models: Partial<Record<RemoteProvider, string>>;
  /**
   * Sólo el turno de práctica (entender el mensaje y la respuesta de Emma) va a
   * la nube; todo lo demás sigue local (#348). Opt-in: por defecto apagado.
   */
  replyInCloud: boolean;
}

export const DEFAULT_AI_SETTINGS: AiRemoteSettings = {
  mode: "local",
  provider: "gemini",
  models: {},
  replyInCloud: false,
};

/** Estado de configuración de llaves por proveedor (viene del proceso main). */
export type KeyStatus = Partial<Record<RemoteProvider, boolean>>;

export function providerInfo(id: RemoteProvider): RemoteProviderInfo {
  return REMOTE_PROVIDERS.find((p) => p.id === id) ?? REMOTE_PROVIDERS[0];
}

/** Modelo efectivo para un proveedor (el elegido o su default). */
export function modelFor(settings: AiRemoteSettings, provider: RemoteProvider): string {
  const chosen = settings.models[provider]?.trim();
  return chosen || providerInfo(provider).defaultModel;
}

/** ¿El modo remoto está activo Y hay llave para el proveedor seleccionado? */
export function isRemoteActive(settings: AiRemoteSettings, keys: KeyStatus): boolean {
  return settings.mode === "remote" && !!keys[settings.provider];
}

/** Cuánto de la conversación sale del equipo con estos ajustes. */
export type CloudScope = "none" | "some" | "all";

/**
 * Lo que la app puede afirmar sobre la privacidad (#396): `all` en modo
 * remoto; `some` en híbrido o con las respuestas de la práctica en la nube;
 * `none` sólo cuando nada sale. Mira la intención configurada, no si hay
 * llave: prometer «100% local» con la nube elegida sería afirmar de más.
 */
export function cloudScopeOf(settings: AiRemoteSettings): CloudScope {
  if (settings.mode === "remote") return "all";
  if (settings.mode === "hybrid" || settings.replyInCloud) return "some";
  return "none";
}

/** Normaliza un objeto arbitrario a AiRemoteSettings válido (sanea persistencia). */
export function normalizeSettings(raw: unknown): AiRemoteSettings {
  const r = (raw ?? {}) as Partial<AiRemoteSettings>;
  const mode: AiMode = r.mode === "remote" ? "remote" : r.mode === "hybrid" ? "hybrid" : "local";
  const provider: RemoteProvider = REMOTE_PROVIDERS.some((p) => p.id === r.provider)
    ? (r.provider as RemoteProvider)
    : "gemini";
  const models: Partial<Record<RemoteProvider, string>> = {};
  if (r.models && typeof r.models === "object") {
    for (const p of REMOTE_PROVIDERS) {
      const v = (r.models as Record<string, unknown>)[p.id];
      // Sólo modelos que todavía se ofrecen: uno retirado vuelve al default.
      if (typeof v === "string" && p.models.includes(v.trim())) models[p.id] = v.trim();
    }
  }
  const replyInCloud = (raw as { replyInCloud?: unknown } | null)?.replyInCloud === true;
  return { mode, provider, models, replyInCloud };
}

const STORAGE_KEY = "ai_remote_settings";

/** Lee los ajustes de localStorage (o los por defecto). */
export function loadAiSettings(): AiRemoteSettings {
  if (typeof localStorage === "undefined") return DEFAULT_AI_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_AI_SETTINGS;
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

/** Evento de ventana que avisa que los ajustes cambiaron (lo escucha el sello, #396). */
export const AI_SETTINGS_EVENT = "emma:ai-settings";

/** Persiste los ajustes en localStorage y avisa a quien los esté mostrando. */
export function saveAiSettings(settings: AiRemoteSettings): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore quota */
  }
  // Avisar es secundario: sin ventana real (pruebas, SSR) guardar igual vale.
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new Event(AI_SETTINGS_EVENT));
  }
}
