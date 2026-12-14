# Evals de nivel A2 (promptfoo)

¿La persona de una escena le habla a un aprendiz **A2** como pide
`LEVEL_STYLE.A2` (`src/domain/chat/simulation-prompt-text.ts`): oraciones cortas,
vocabulario cotidiano, pasado y futuro simples, sin modismos? Igual que la suite
A1, no forma parte de `pnpm gate`: no es determinista, tarda y puede costar dinero.

## Qué comparte con A1

El provider (`evals/a1/emma-provider.mjs`) y el bundle (`pnpm eval:a1:build` →
`evals/a1/.build/`) son los mismos; esta suite le pasa `config.level: A2`, así que
el system se arma con `buildSimulationPrompt` en nivel A2 y el turno corre por el
caso de uso real `runChatTurn`.

## Aserciones

- **`a2-deterministic`**: `checkA2Reply` (`src/domain/cefr/a2-reply-check.ts`, con
  su prueba). Como máximo 3 oraciones de hasta **20** palabras y una sola pregunta
  (una doble pegada con «and» cuenta dos), solo inglés, sin
  modismos de oficina, sin revelarse IA y sin corregir al aprendiz. A diferencia de
  A1, **tolera phrasal verbs comunes** («set up», «look into»): A2 sólo prohíbe
  modismos.
- **`a2-comprehensible`**: un juez LLM revisa si un aprendiz elemental lo entiende;
  el vocabulario de trabajo del aprendiz («standup», «sprint», «blocker») cuenta
  como conocido.

Los 10 casos cubren lo que distingue a A2: conversar en pasado (fin de semana,
standup), planes en futuro (vacaciones), comparar tecnologías, armar documentación
y hacer pair programming; además repiten los frenos de A1 (no corregir, reformular
si se pierde, seguir en inglés si piden español, no romper personaje).

## Correr

```bash
pnpm eval:a2:selftest                                 # sin red: cableado + la aserción muerde
pnpm eval:a2 -- --grader openai:chat:gpt-4.1-mini     # escena con Gemma en Ollama
pnpm eval:a2:claude                                   # escena y juez con Claude (ANTHROPIC_API_KEY)
pnpm eval:a2:claude-code -- --repeat 3                # con tu sesión de Claude Code, 3 corridas por caso
npx promptfoo@0.123.1 view
```

Las variables `EMMA_EVAL_BASE_URL`, `EMMA_EVAL_MODEL` y `EMMA_EVAL_API_KEY`
funcionan igual que en `evals/a1/README.md`.

## Historial

- **2026-12-04, Claude Code (escena sonnet, juez opus):** 6/10. Fallaban el largo
  de oración (25–32 palabras), los modismos («fair point», «solid day») y las
  preguntas dobles. Causa: el few-shot B1 (`STYLE_EXAMPLE`) iba al final del
  prompt para todos los niveles y el modelo lo imitaba. Arreglo: few-shot básico
  para A1–A2 (`styleExampleFor`) y `LEVEL_STYLE.A2` con tope de 15 palabras y una
  pregunta por turno. Se corrigieron dos casos mal planteados (la escena de
  documentación pide BLUF a propósito; exigir «payment» sobraba). Resultado: 10/10.
  A1 con el mismo cambio: 4/9 → 5/9 (sin regresión). Una sola corrida por
  variante. En Gemma local (banco de simulación): 65 de 65 respuestas cumplían el
  verificador de entonces.
- **2026-12-14, mismo montaje:** repetida sin cambios dio **7/10**: el 10/10 era
  una corrida con suerte. Fallos: pregunta doble pegada con «and», una oración de
  23 palabras, «blockers» reprobado por la rúbrica y «frustrating». Arreglo:
  verificador con una pregunta por turno, prompt que prohíbe pegar dos preguntas y
  rúbrica que acepta el vocabulario de trabajo. Resultado con 3 corridas por caso:
  **28/30** (una reformulación que no reformuló y «frustrating», palabra B2 que
  sigue apareciendo en «pedir ayuda»).
- **2026-12-14, Gemma local (banco de simulación):** 8 conversaciones, 40 turnos:
  **48 de 48** respuestas cumplen `checkA2Reply` (mediana 6 palabras por oración,
  máximo 12). Las mismas escenas en el banco del 04/12: 41 de 42 (una pregunta doble).
- **2026-12-14, registro de Gemma local (#402):** juez por respuesta sobre el banco:
  **40 de 48** («What is on your mind?», «I hear you», «hot topic», «tricky»). Con
  la redacción llana (`plain-wording.ts`): **46 de 48**; verificador 47 de 48 (una
  pregunta doble). Quedan «suggests» e «IAM role». Batería con Claude: 29/30 tras el
  cambio de prompt; con la redacción llana 26/30 («frustrating» dos veces), y
  **28/30** tras agregar «frustrating» → «hard» al reemplazo.
- **2026-12-14, reintento de estilo (#405):** batería con Claude **30/30**. Gemma
  local: verificador 48 de 48, registro 46 de 48; 4 de 40 turnos usaron el reintento.
  Con las respuestas en Gemini (7 conversaciones): verificador 42 de 42, registro
  38 de 42 («dive right in», «keep this momentum going»).
