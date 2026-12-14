import { describe, it, expect, vi } from 'vitest';
import {
  buildGenerateRequest,
  buildVerifyRequest,
  parseGenerateResponse,
  describeRemoteError,
  RemoteHttpError,
  withRetry,
  parseKeySetArgs,
  parseRemoteGenerateArgs,
} from '../services/ai-remote-http';

describe('buildGenerateRequest', () => {
  it('Gemini lleva la llave en el header x-goog-api-key, nunca en la URL', () => {
    const { url, init } = buildGenerateRequest('gemini', 'SECRETA', 'gemini-2.5-flash', 'hi', 'sys');
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
    expect(url).not.toContain('SECRETA');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('SECRETA');
    const body = JSON.parse(init.body as string);
    expect(body.contents[0].parts[0].text).toBe('hi');
    expect(body.systemInstruction.parts[0].text).toBe('sys');
  });

  it('OpenAI usa Bearer y antepone el system', () => {
    const { url, init } = buildGenerateRequest('openai', 'k', 'gpt-4o-mini', 'hi', 'sys');
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer k');
    expect(JSON.parse(init.body as string).messages[0]).toEqual({ role: 'system', content: 'sys' });
  });

  it('Anthropic usa x-api-key y la versión de la API', () => {
    const { init } = buildGenerateRequest('anthropic', 'k', 'claude-haiku-4-5', 'hi');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('k');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(JSON.parse(init.body as string).system).toBeUndefined();
  });
});

describe('buildVerifyRequest', () => {
  it('verifica con el listado de modelos: no consume cuota de generación', () => {
    expect(buildVerifyRequest('gemini', 'k').url).toBe('https://generativelanguage.googleapis.com/v1beta/models');
    expect(buildVerifyRequest('openai', 'k').url).toBe('https://api.openai.com/v1/models');
    expect(buildVerifyRequest('anthropic', 'k').url).toBe('https://api.anthropic.com/v1/models');
    expect(buildVerifyRequest('gemini', 'k').init.method).toBe('GET');
  });
});

describe('parseGenerateResponse', () => {
  it('une las partes de texto de cada proveedor', () => {
    expect(parseGenerateResponse('gemini', { candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] })).toBe('ab');
    expect(parseGenerateResponse('openai', { choices: [{ message: { content: ' x ' } }] })).toBe('x');
    expect(parseGenerateResponse('anthropic', { content: [{ text: 'y' }, { type: 'other' }] })).toBe('y');
  });

  it('respuesta sin forma esperada devuelve vacío', () => {
    expect(parseGenerateResponse('gemini', null)).toBe('');
    expect(parseGenerateResponse('openai', {})).toBe('');
  });
});

describe('describeRemoteError', () => {
  it('429 explica la cuota y sugiere el modelo liviano o esperar', () => {
    const msg = describeRemoteError('gemini', 429);
    expect(msg).toMatch(/quota|limit/i);
    expect(msg).toContain('gemini-flash-lite-latest');
  });

  it('401/403 dice que la llave es inválida', () => {
    expect(describeRemoteError('openai', 401)).toMatch(/key/i);
    expect(describeRemoteError('gemini', 403)).toMatch(/key/i);
  });

  it('5xx dice que el proveedor no responde', () => {
    expect(describeRemoteError('anthropic', 503)).toMatch(/unavailable|try again/i);
  });

  it('Gemini 400 con API_KEY_INVALID también es llave inválida', () => {
    expect(describeRemoteError('gemini', 400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}')).toMatch(/key/i);
  });
});

describe('withRetry', () => {
  const sleep = vi.fn(async () => {});

  it('reintenta 429 y 5xx con espera creciente y devuelve el éxito', async () => {
    sleep.mockClear();
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new RemoteHttpError(429, 'q'))
      .mockRejectedValueOnce(new RemoteHttpError(503, 'down'))
      .mockResolvedValueOnce('ok');
    await expect(withRetry(fn, { attempts: 3, baseDelayMs: 100, sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenNthCalledWith(1, 100);
    expect(sleep).toHaveBeenNthCalledWith(2, 200);
  });

  it('no reintenta errores que no son transitorios (401)', async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new RemoteHttpError(401, 'bad'));
    await expect(withRetry(fn, { attempts: 3, baseDelayMs: 1, sleep })).rejects.toMatchObject({ status: 401 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('agotados los intentos, propaga el último error', async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValue(new RemoteHttpError(429, 'q'));
    await expect(withRetry(fn, { attempts: 2, baseDelayMs: 1, sleep })).rejects.toMatchObject({ status: 429 });
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('validación de la entrada del IPC (Zod)', () => {
  it('acepta un proveedor conocido y una llave de texto', () => {
    expect(parseKeySetArgs('gemini', '  abc ')).toEqual({ provider: 'gemini', key: 'abc' });
  });

  it('rechaza proveedor desconocido o llave que no es texto', () => {
    expect(() => parseKeySetArgs('evil', 'k')).toThrow();
    expect(() => parseKeySetArgs('gemini', 42)).toThrow();
  });

  it('valida los argumentos de generación', () => {
    expect(parseRemoteGenerateArgs({ provider: 'openai', model: 'gpt-4o-mini', prompt: 'hi' })).toMatchObject({ provider: 'openai' });
    expect(() => parseRemoteGenerateArgs({ provider: 'openai', model: '', prompt: 'hi' })).toThrow();
    expect(() => parseRemoteGenerateArgs({ provider: 'gemini', model: 'm', prompt: 3 })).toThrow();
  });

  it('el modelo no puede romper la ruta de la URL', () => {
    expect(() => parseRemoteGenerateArgs({ provider: 'gemini', model: '../x?key=1', prompt: 'hi' })).toThrow();
  });
});

describe("Gemini sin razonamiento para el diálogo (#353)", () => {
  // Medido con el banco: gemini-2.5-flash tardó 8,3 s por línea de diálogo
  // porque razonaba antes de cada respuesta (thinking dinámico por defecto).
  it.each(["gemini-2.5-flash"])("%s pide thinkingBudget 0", (model) => {
    const { init } = buildGenerateRequest("gemini", "k", model, "hi", "sys");
    expect(JSON.parse(String(init.body)).generationConfig).toEqual({ thinkingConfig: { thinkingBudget: 0 } });
  });

  it("gemini-2.5-pro no admite apagarlo: no se manda", () => {
    const { init } = buildGenerateRequest("gemini", "k", "gemini-2.5-pro", "hi", "sys");
    expect(JSON.parse(String(init.body)).generationConfig).toBeUndefined();
  });
});

// #393: DeepSeek y OpenRouter hablan el API de OpenAI; cambian la base, la
// verificación de la llave y la forma del id de modelo.
describe('DeepSeek y OpenRouter (#393)', () => {
  it('DeepSeek genera contra su base con Bearer y sin razonamiento', () => {
    const { url, init } = buildGenerateRequest('deepseek', 'k', 'deepseek-flash', 'hi', 'sys');
    expect(url).toBe('https://api.deepseek.com/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer k');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('deepseek-flash');
    expect(body.messages).toEqual([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    // Razona por defecto: una línea de diálogo no lo necesita (mismo motivo que #353).
    expect(body.thinking).toEqual({ type: 'disabled' });
  });

  it('OpenRouter genera contra su base con Bearer y el modelo con barra', () => {
    const { url, init } = buildGenerateRequest('openrouter', 'k', 'openai/gpt-5-mini', 'hi');
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer k');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('openai/gpt-5-mini');
    expect(body.thinking).toBeUndefined();
  });

  it('OpenAI no recibe el parámetro de razonamiento de DeepSeek', () => {
    const { init } = buildGenerateRequest('openai', 'k', 'gpt-4o-mini', 'hi');
    expect(JSON.parse(init.body as string).thinking).toBeUndefined();
  });

  it('la llave se verifica en un endpoint que la exige', () => {
    expect(buildVerifyRequest('deepseek', 'k').url).toBe('https://api.deepseek.com/models');
    // El listado de modelos de OpenRouter es público: no valida nada.
    expect(buildVerifyRequest('openrouter', 'k').url).toBe('https://openrouter.ai/api/v1/key');
    expect((buildVerifyRequest('openrouter', 'k').init.headers as Record<string, string>).authorization).toBe('Bearer k');
  });

  it('leen la respuesta con la forma de OpenAI', () => {
    const data = { choices: [{ message: { content: ' hola ' } }] };
    expect(parseGenerateResponse('deepseek', data)).toBe('hola');
    expect(parseGenerateResponse('openrouter', data)).toBe('hola');
  });

  it('los errores nombran al proveedor; 402 dice que falta crédito', () => {
    expect(describeRemoteError('deepseek', 401)).toMatch(/DeepSeek.*key/i);
    expect(describeRemoteError('openrouter', 402)).toMatch(/OpenRouter.*credit/i);
    expect(describeRemoteError('openrouter', 429)).not.toContain('gemini');
  });

  it('el borde IPC acepta ambos proveedores', () => {
    expect(parseKeySetArgs('deepseek', 'k').provider).toBe('deepseek');
    expect(parseKeySetArgs('openrouter', 'k').provider).toBe('openrouter');
  });

  it('sólo OpenRouter admite ids con proveedor/modelo:variante', () => {
    for (const model of ['openrouter/free', 'google/gemma-4-26b-a4b-it:free', '~deepseek/deepseek-flash-latest']) {
      expect(parseRemoteGenerateArgs({ provider: 'openrouter', model, prompt: 'hi' }).model).toBe(model);
    }
    expect(() => parseRemoteGenerateArgs({ provider: 'openai', model: 'openai/gpt-5-mini', prompt: 'hi' })).toThrow();
    expect(() => parseRemoteGenerateArgs({ provider: 'gemini', model: 'a/b', prompt: 'hi' })).toThrow();
  });

  it('ni en OpenRouter el modelo puede traer rutas raras', () => {
    for (const model of ['../x', 'a/b/c', 'a//b', 'a/b?x=1', 'a b', '/a']) {
      expect(() => parseRemoteGenerateArgs({ provider: 'openrouter', model, prompt: 'hi' }), model).toThrow();
    }
  });
});
