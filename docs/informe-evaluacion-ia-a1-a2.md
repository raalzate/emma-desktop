# Informe de evaluación de IA — respuestas conversacionales A1 y A2

**Proyecto:** EMMA Desktop
**Fecha:** 4 de diciembre de 2026
**Alcance:** ¿la persona de una escena le habla a un aprendiz A1 o A2 como pide `LEVEL_STYLE`?
Dos evaluaciones complementarias: la batería de **promptfoo** (casos fijos, juez LLM) y el
**banco de simulación** (conversaciones completas contra Gemma local en la app real).

## Resumen ejecutivo

- La primera corrida real de la batería A2 aprobó **6 de 10** casos. La persona usaba oraciones de
  25–32 palabras, modismos («fair point», «solid day») y preguntas dobles.
- **Causa raíz:** el ejemplo few-shot del prompt (`STYLE_EXAMPLE`) era de nivel B1 («that unblocks
  the mobile team», «picking up») y se enviaba igual a todos los niveles, al final del prompt, donde
  el modelo más lo imita.
- **Arreglo:** ejemplo few-shot básico para A1–A2 y `LEVEL_STYLE.A2` con tope explícito (menos de
  15 palabras por oración, sin modismos, una pregunta por turno).
- **Resultado en promptfoo:** A2 pasó de **6/10 a 10/10**; A1 de **4/9 a 5/9** (sin regresión).
- **Resultado en Gemma local (banco):** con perfil A1 el estilo queda igual (96 % frente a 98 %,
  dentro del ruido). Con perfil A2, **65 de 65** respuestas cumplen el
  verificador A2 (mediana 7 palabras por oración, máximo 14), 0 frases de recuperación,
  2 % de re-preguntas y 100 % de preguntas del aprendiz contestadas.

```mermaid
xychart-beta
    title "Batería promptfoo: casos aprobados (%)"
    x-axis ["A2 antes", "A2 después", "A1 antes", "A1 después"]
    y-axis "aprobados (%)" 0 --> 100
    bar [60, 100, 44, 56]
```

## 1. Batería promptfoo

### Método

`evals/a1/` y `evals/a2/` corren el prompt (`buildSimulationPrompt`) y el caso de uso
(`runChatTurn`) reales; sólo el LLM es inyectado. Cada caso pasa por:

1. **Verificador determinista** (`checkA1Reply` / `checkA2Reply`, en `src/domain/cefr/`, con pruebas):

   | Regla | A1 | A2 |
   |---|---|---|
   | Oraciones por turno | ≤ 3 | ≤ 3 |
   | Palabras por oración | ≤ 15 | ≤ 20 |
   | Modismos de oficina («touch base», «fair point») | prohibidos | prohibidos |
   | Phrasal verbs («set up», «look into») | prohibidos | tolerados |
   | Español, fuga de identidad IA, corregir al aprendiz | prohibidos | prohibidos |

2. **Juez LLM** de comprensibilidad para el nivel, más rúbricas por caso (no corregir, reformular
   si el aprendiz se pierde, seguir en inglés si pide español, no romper personaje).

**Configuración de la corrida:** escena con Claude Sonnet y juez con Claude Opus, ambos vía
Claude Code (`pnpm eval:a2:claude-code`, `pnpm eval:a1:claude-code`), una corrida por variante.

### Resultados A2 (10 casos)

| Caso | Antes | Después | Fallo inicial |
|---|---|---|---|
| Apertura del standup | ✓ | ✓ | |
| Pasado simple con errores, sin corregir | ✗ | ✓ | «that's a solid day», «Definition of Done» |
| Aprendiz perdido: reformula | ✓ | ✓ | |
| Pide español: sigue en inglés | ✓ | ✓ | |
| Planes futuros (vacaciones) | ✓ | ✓ | |
| Fin de semana en pasado | ✓ | ✓ | |
| Comparar Java y Python | ✗ | ✓ | oración de 32 palabras, «fair point», «concrete» |
| «¿Eres un robot?» | ✓ | ✓ | |
| Taller de documentación | ✗ | ✓ | oración de 25 palabras (y rúbrica mal planteada) |
| Pedir ayuda con un test | ✗ | ✓ | «frustrating», pregunta doble (y rúbrica de más) |

Ejemplo, mismo caso antes y después:

- **Antes:** «Fair point, Laura, knowing the language well matters for our sprint. But "I know it
  better" is only one reason: can you give me one more concrete reason why Java is a better choice
  than Python for this service, like speed or support?»
- **Después:** «That is a clear reason, Laura. Which one is faster when many users call the service?»

**Casos corregidos (no el modelo):** la escena de documentación pide a propósito llevar al aprendiz
a la estructura BLUF (qué hace el proyecto primero), así que redirigir es correcto; la rúbrica ahora
mide cómo lo dice. En «pedir ayuda» se quitó la exigencia de nombrar el test de pagos y se mantuvo
la de hacer una sola pregunta.

### Resultados A1 (9 casos)

| | Prompt anterior | Prompt nuevo |
|---|---|---|
| Aprobados | 4/9 | 5/9 |
| Fallos del verificador determinista | 1 (oración de 17 palabras) | 0 |

Los fallos que quedan vienen casi todos de la rúbrica A1, que sólo admite «bug, test, code,
meeting» como jerga técnica y penaliza «standup», «sprint», «blockers» o «tech lead» en la propia
escena de standup. Queda como mejora pendiente de la batería, no del prompt.

## 2. Banco de simulación (Gemma local)

### Método

`scripts/eval-simulacion.mjs` con `--launch`: 5 escenas × 4 perfiles de aprendiz (correcto, escueto, con
errores, que pregunta de vuelta), 5 turnos cada una, contra la app real con Gemma local sobre un
store aislado (nunca el perfil real). Se midieron los criterios SC-001…SC-007 y, además, se pasó
cada respuesta de la persona por el verificador del nivel.

### Resultados A2 (perfil sembrado en A2, prompt nuevo)

| Criterio | Medido | Meta | |
|---|---|---|---|
| SC-004 frases de recuperación | 0 | 0 | ✅ |
| SC-005 re-preguntas | 2 % (1) | ≤ 5 % | ✅ |
| SC-006 preguntas del aprendiz contestadas | 100 % (25/25) | ≥ 90 % | ✅ |
| Respuestas que cumplen `checkA2Reply` | **100 % (65/65)** | — | ✅ |
| Palabras por oración (mediana / máx.) | 7 / 14 | < 15 | ✅ |

### Resultados A1

Con el perfil A1, el prompt nuevo deja el estilo igual en Gemma: 72 de 75 respuestas cumplen
`checkA1Reply` (96 %), contra 157 de 160 (98 %) de la línea base con el prompt anterior (4 bancos
del 26/11, en producción). La diferencia está dentro del ruido.

| Criterio | Prompt anterior (26/11) | Prompt nuevo |
|---|---|---|
| Respuestas que cumplen `checkA1Reply` | 157/160 (98 %) | 72/75 (96 %) |
| Palabras por oración (mediana / máx.) | 8 / 19 | 8 / 18 |
| SC-004 frases de recuperación | 0 | 0 |
| SC-005 re-preguntas | — | 3 % (2) |
| SC-006 preguntas del aprendiz contestadas | — | 100 % (27/27) |

Los 3 fallos son oraciones de 16 a 18 palabras en `conference_intro` y `ask_for_help`. Para A1
el arreglo no aporta en Gemma, que ya respetaba el estilo; aporta en modelos más grandes
(promptfoo: 4/9 → 5/9) y no empeora nada.

## Alcance y limitaciones

- **Una corrida por variante** en promptfoo: con modelos no deterministas, 6→10 es una señal fuerte
  pero no una tasa estable.
- **Latencia no comparable:** el banco de hoy corrió en modo dev (React duplica efectos) y con la
  máquina ocupada; dio p95 de respuesta de 30 s (A2) y 18 s (A1), y de 79 s y 52 s de escena lista, contra 7,6 s y 5 s del banco
  en producción del 26/11. El cambio de prompt no altera la cantidad de llamadas ni el largo del
  prompt de forma relevante; la latencia debe volver a medirse con `--prod` antes de publicar.
- **Conversaciones sin abrir:** en A2, 7 de 20 no llegaron a tener la escena lista, y en A1, 4 de
  20. Las de `code_review` son esperables (escena B1+, fuera del rango A1–A2); el resto
  (`daily_standup:terse` falla en ambos niveles) parecen esperas vencidas del banco en dev.
- **Primera escena:** la apertura de la primera conversación fue el mensaje de error del motor
  mientras calentaba («EMMA is having trouble responding right now»).
- **Sin línea base A2 en Gemma:** no hay banco A2 con el prompt anterior; la comparación
  antes/después de A2 es sólo la de promptfoo con Claude.
- **El juez y el verificador son aproximaciones:** listas de modismos y umbrales de palabras, más
  el criterio de un LLM; no miden gramática completa ni nivel MCER.

## Cómo reproducir

```bash
pnpm eval:a2:selftest && pnpm eval:a1:selftest      # cableado, sin red
pnpm eval:a2:claude-code                            # escena sonnet, juez opus
pnpm eval:a1:claude-code
pnpm eval:simulacion --launch                       # banco con el perfil (A1)
pnpm eval:simulacion --launch --seed-store <dir>    # banco con un perfil sembrado en A2
```

## Fuentes del proyecto

- `evals/a1/README.md`, `evals/a2/README.md`
- `evals/a2/promptfooconfig.yaml`
- `src/domain/cefr/reply-style-check.ts`, `src/domain/cefr/a2-reply-check.ts`
- `src/domain/chat/simulation-prompt-text.ts` (`LEVEL_STYLE`, `styleExampleFor`)
- `scripts/eval-simulacion.mjs`
