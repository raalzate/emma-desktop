# Evals de nivel B1 (promptfoo)

¿La persona de una escena le habla a un aprendiz **B1** como pide
`LEVEL_STYLE.B1` (`src/domain/chat/simulation-prompt-text.ts`): vocabulario
profesional cotidiano, tiempos variados y, de vez en cuando, un phrasal verb o un
modismo común? B1 es el nivel bisagra: ya no es inglés de principiante, pero
tampoco el registro pleno de B2. Igual que las demás suites, no forma parte de
`pnpm gate`: no es determinista, tarda y puede costar dinero.

## Qué comparte con las otras suites

El provider (`evals/a1/emma-provider.mjs`) y el bundle (`pnpm eval:a1:build` →
`evals/a1/.build/`) son los mismos; esta suite le pasa `config.level: B1`, así que
el system se arma con `buildSimulationPrompt` en nivel B1 y el turno corre por el
caso de uso real `runChatTurn`.

## Aserciones

- **`b1-deterministic`**: `checkB1Reply` (`src/domain/cefr/b1-reply-check.ts`, con
  su prueba). Como máximo 3 oraciones de hasta **25** palabras y **una** pregunta
  (una doble pegada con «and» cuenta dos), solo inglés, sin revelarse IA y sin
  corregir al aprendiz. No prohíbe modismos ni phrasal verbs.
- **`b1-register`**: un juez LLM revisa que el registro sea B1: falla si suena a
  inglés simplificado de principiante y también si se pasa (más de un modismo,
  modismos raros, jerga, gramática avanzada).

Los 10 casos cubren lo propio del nivel: pedir que una estimación se concrete,
pedir un ejemplo ante una respuesta vaga (entrevista), explicar una palabra en
inglés («flaky»), contestar cuando el aprendiz pregunta de vuelta, recibir una
crítica entre pares y seguir una respuesta técnica; además repiten los frenos de
todos los niveles (no corregir, no romper personaje, seguir en inglés si piden
español).

## Correr

```bash
pnpm eval:b1:selftest                                 # sin red: cableado + la aserción muerde
pnpm eval:b1 -- --grader openai:chat:gpt-4.1-mini     # escena con Gemma en Ollama
pnpm eval:b1:claude                                   # escena y juez con Claude (ANTHROPIC_API_KEY)
pnpm eval:b1:claude-code -- --repeat 3                # con tu sesión de Claude Code, 3 corridas por caso
npx promptfoo@0.123.1 view
```

Las variables `EMMA_EVAL_BASE_URL`, `EMMA_EVAL_MODEL` y `EMMA_EVAL_API_KEY`
funcionan igual que en `evals/a1/README.md`. Medí con `--repeat 3` y reportá
corridas aprobadas sobre el total.

## Historial

- **2026-12-14, Claude Code (escena sonnet, juez opus), 3 corridas por caso:**
  **12/30**. El registro falló sólo en 2 corridas (un turno que le hablaba al
  aprendiz como a un principiante: «just use simple words»). El resto: 14 turnos
  pegaban dos preguntas con «and» («How would you break the work down, and which
  part worries you most?») y 4 traían oraciones de 28 a 36 palabras. Causa:
  `LEVEL_STYLE.B1` no decía nada del largo ni de las preguntas. Arreglo:
  «Sentences under 20 words; ask ONE thing per turn — never join two questions
  with 'and'». Resultado: **29/30**. El fallo restante era del verificador, no de
  la persona: contaba como pregunta la coletilla tras una cita («"fix this,"
  right?»); corregido con prueba.
- **2026-12-14, Gemma local (banco de simulación, perfil sembrado en B1):**
  9 conversaciones, 45 turnos por corrida. **54 de 54** respuestas cumplen
  `checkB1Reply` con el prompt nuevo (mediana 8 palabras por oración, máximo 18)
  y también con el anterior (máximo 22): Gemma ya respetaba el estilo, el arreglo
  aporta en modelos más grandes. Juez de registro, una llamada por respuesta:
  **51 de 54**; dos turnos con demasiada jerga («let's crush this sprint»,
  «fueled up on my third coffee») y un saludo demasiado básico.
- **2026-12-14 (#405):** con la frase de recuperación llana de #402 la batería bajó a
  28/30 («Okay. Tell me more, please.» reprobó `b1-register` dos veces). Con la
  recuperación por nivel (natural desde B1): **30/30**.
