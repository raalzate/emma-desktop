# Evals de nivel C1 (promptfoo)

¿La persona de una escena le habla a un aprendiz **C1** como pide
`LEVEL_STYLE.C1` (`src/domain/chat/simulation-prompt-text.ts`): inglés rico,
idiomático y rápido, con humor, indirectas y estructuras complejas, exigiéndolo como
un colega nativo? En C1 el riesgo es **quedarse corta** (hablarle como a un B1) o
convertir el turno en un párrafo. Igual que las demás suites, no forma parte de
`pnpm gate`: no es determinista, tarda y puede costar dinero.

## Qué comparte con las otras suites

El provider (`evals/a1/emma-provider.mjs`) y el bundle (`pnpm eval:a1:build` →
`evals/a1/.build/`) son los mismos; esta suite le pasa `config.level: C1`. El turno
corre por el caso de uso real `runChatTurn`, con el reintento de estilo activo.

## Aserciones

- **`c1-deterministic`**: `checkC1Reply` (`src/domain/cefr/c1-reply-check.ts`, con
  su prueba). Es un turno hablado: como máximo 3 oraciones de hasta **35** palabras
  y 2 preguntas, solo inglés, sin revelarse IA y sin corregir al aprendiz. No prohíbe
  vocabulario.
- **`c1-register`**: un juez LLM revisa que suene a colega nativo (redacción
  idiomática, matices, humor o estructuras complejas) y falla si suena a inglés
  simplificado o a texto escrito.

Los 10 casos son las situaciones de `evals/b2/` (desacuerdo, negociación, pregunta
directa, hipótesis, no corregir, no romper personaje, seguir en inglés), con un
modismo menos común en el caso de explicación («kicking the can down the road»).
Los mensajes del aprendiz son los de B2: la suite mide a la persona, no al aprendiz.

## Correr

```bash
pnpm eval:c1:selftest                                 # sin red: cableado + la aserción muerde
pnpm eval:c1 -- --grader openai:chat:gpt-4.1-mini     # escena con Gemma en Ollama
pnpm eval:c1:claude                                   # escena y juez con Claude (ANTHROPIC_API_KEY)
pnpm eval:c1:claude-code -- --repeat 3                # con tu sesión de Claude Code, 3 corridas por caso
npx promptfoo@0.123.1 view
```

Las variables `EMMA_EVAL_BASE_URL`, `EMMA_EVAL_MODEL` y `EMMA_EVAL_API_KEY`
funcionan igual que en `evals/a1/README.md`. Con modelos no deterministas una sola
corrida engaña: medí con `--repeat 3` y reportá corridas aprobadas sobre el total.

## Historial
- **2026-12-14, Claude Code (escena sonnet, juez opus), 3 corridas por caso:**
  primera medición **25/30**: 4 fallos de `c1-register` (turnos demasiado llanos; en
  «pide español» la persona anunciaba «I'll keep it simple») y uno de
  `handles-disagreement`. Con «Never simplify or offer to keep it simple» en
  `LEVEL_STYLE.C1`: **29/30**.
- **2026-12-14, Gemma local (banco, 8 conversaciones de standup y code review):**
  48 de 48 respuestas cumplen `checkC1Reply` y 48 de 48 pasan el juez de registro por
  respuesta (rúbrica permisiva). Mediana de 7 palabras por oración: Gemma no habla
  muy distinto en C1 que en B2.
