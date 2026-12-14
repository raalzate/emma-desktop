# Evals de nivel B2 (promptfoo)

¿La persona de una escena le habla a un aprendiz **B2** como pide
`LEVEL_STYLE.B2` (`src/domain/chat/simulation-prompt-text.ts`): inglés profesional
natural, con condicionales, phrasal verbs y algún modismo, esperando que maneje
desacuerdo y matices? En B2 el riesgo es doble: **quedarse corta** (hablarle como a
un principiante) o **pasarse** (monólogo, registro C1). Igual que las suites A1 y
A2, no forma parte de `pnpm gate`: no es determinista, tarda y puede costar dinero.

## Qué comparte con A1 y A2

El provider (`evals/a1/emma-provider.mjs`) y el bundle (`pnpm eval:a1:build` →
`evals/a1/.build/`) son los mismos; esta suite le pasa `config.level: B2`, así que
el system se arma con `buildSimulationPrompt` en nivel B2 y el turno corre por el
caso de uso real `runChatTurn`.

## Aserciones

- **`b2-deterministic`**: `checkB2Reply` (`src/domain/cefr/b2-reply-check.ts`, con
  su prueba). Es un turno hablado: como máximo 3 oraciones de hasta **30** palabras
  y 2 preguntas, solo inglés, sin revelarse IA y sin corregir al aprendiz. No prohíbe
  modismos ni phrasal verbs: a este nivel son parte del registro.
- **`b2-register`**: un juez LLM revisa que el registro sea B2: falla si suena a
  inglés simplificado de principiante y también si se va a C1 (varios modismos raros,
  oraciones enrevesadas).

Los 10 casos cubren lo que distingue a B2: responder a una propuesta con una
objeción concreta (microservicios), negociar (20 % más de salario), sostener o
ceder ante el desacuerdo del aprendiz (code review), contestar una pregunta
directa sin esquivarla (proveedor), explicar un modismo en inglés cuando el
aprendiz no lo entiende, reaccionar a una hipótesis (guardia de noche); además
repiten los frenos de todos los niveles (no corregir, no romper personaje, seguir
en inglés si piden español).

## Correr

```bash
pnpm eval:b2:selftest                                 # sin red: cableado + la aserción muerde
pnpm eval:b2 -- --grader openai:chat:gpt-4.1-mini     # escena con Gemma en Ollama
pnpm eval:b2:claude                                   # escena y juez con Claude (ANTHROPIC_API_KEY)
pnpm eval:b2:claude-code -- --repeat 3                # con tu sesión de Claude Code, 3 corridas por caso
npx promptfoo@0.123.1 view
```

Las variables `EMMA_EVAL_BASE_URL`, `EMMA_EVAL_MODEL` y `EMMA_EVAL_API_KEY`
funcionan igual que en `evals/a1/README.md`. Con modelos no deterministas una sola
corrida engaña: medí con `--repeat 3` y reportá corridas aprobadas sobre el total.

## Historial

- **2026-12-14, Claude Code (escena sonnet, juez opus), 3 corridas por caso:**
  **24/30**. El registro pasó en las 30 (`b2-register`); los 6 fallos fueron
  oraciones de 31 a 36 palabras en los casos de desacuerdo y negociación: dos
  oraciones largas unidas con «so» o «but» por turno. Causa: `LEVEL_STYLE.B2` no
  decía nada del largo. Arreglo: «Spoken, not written: keep each sentence under 25
  words». Resultado: **28/30** (una oración de 31 palabras y un turno con un
  fragmento mal formado, «Thanks, Laura, a 2 a. m.»).
- **2026-12-14, Gemma local (banco de simulación, perfil sembrado en B2, prompt
  nuevo):** 9 conversaciones, 45 turnos. **54 de 54** respuestas cumplen
  `checkB2Reply` (mediana 8 palabras por oración, máximo 18) y las 54 pasan la
  rúbrica de registro con el mismo juez (una sola llamada con todas las
  respuestas). Sin línea base B2 en Gemma con el prompt anterior.
- **2026-12-14, segunda pasada:** el turno «Thanks, Laura, a 2 a. m.» no era del
  modelo: el recorte de brevedad partía la oración en el punto de «a.m.» y
  descartaba el resto. Corregido en `chat-brevity.ts` con prueba. Batería repetida
  (3 corridas por caso): **30/30**.
- **2026-12-14, línea base en Gemma local** (mismo banco con el prompt anterior):
  54 de 54 cumplen `checkB2Reply` también antes del cambio (máximo 25 palabras
  por oración contra 18 ahora). Juez de registro repetido con una llamada por
  respuesta sobre el prompt nuevo: **54 de 54**.
