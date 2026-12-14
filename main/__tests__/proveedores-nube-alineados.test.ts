/**
 * Los proveedores de nube se declaran dos veces: en el main (quién puede
 * guardar llave y generar) y en el renderer (qué ofrece Ajustes). Si se
 * desalinean, Ajustes ofrece un proveedor que el borde IPC rechaza (#393).
 */
import { describe, expect, it } from 'vitest';
import { REMOTE_PROVIDERS as MAIN, parseRemoteGenerateArgs } from '../services/ai-remote-http';
import { REMOTE_PROVIDERS as UI, normalizeSettings, providerInfo } from '../../src/lib/ai/remote-settings';

describe('proveedores de nube: main y Ajustes alineados', () => {
  it('ofrecen los mismos proveedores, incluidos DeepSeek y OpenRouter', () => {
    expect(UI.map((p) => p.id).sort()).toEqual([...MAIN].sort());
    expect(MAIN).toContain('deepseek');
    expect(MAIN).toContain('openrouter');
  });

  it('todo modelo sugerido pasa la validación del borde IPC', () => {
    for (const p of UI) {
      expect(p.models).toContain(p.defaultModel);
      for (const model of p.models) {
        expect(() => parseRemoteGenerateArgs({ provider: p.id, model, prompt: 'hi' }), `${p.id}:${model}`).not.toThrow();
      }
    }
  });

  it('cada proveedor nuevo trae etiqueta y enlace https a sus llaves', () => {
    expect(providerInfo('deepseek').label).toBe('DeepSeek');
    expect(providerInfo('openrouter').label).toBe('OpenRouter');
    for (const p of UI) expect(p.keysUrl).toMatch(/^https:\/\//);
  });

  it('las preferencias guardadas conservan el proveedor nuevo y su modelo', () => {
    const s = normalizeSettings({ mode: 'remote', provider: 'openrouter', models: { openrouter: 'openrouter/auto' } });
    expect(s.provider).toBe('openrouter');
    expect(s.models.openrouter).toBe('openrouter/auto');
  });

  it('un proveedor desconocido sigue cayendo a Gemini', () => {
    expect(normalizeSettings({ provider: 'evil' }).provider).toBe('gemini');
  });
});
