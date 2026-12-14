# Evals de nivel A1 (promptfoo)

¿La persona de una escena le habla a un aprendiz **A1** como pide
`LEVEL_STYLE.A1` (`src/domain/chat/simulation-prompt-text.ts`)? Estas pruebas lo
miden contra un modelo real. No son parte de `pnpm gate`: no son deterministas,
tardan y pueden costar dinero.

## Qué se ejecuta

- `emma-provider.mjs` arma el system con `buildSimulationPrompt` (nivel A1, perfil
  de prueba «Laura») y corre el caso de uso real `runChatTurn` —limpieza,
  guardias y reintentos incluidos— con un `LlmGenerate` inyectado que habla con
  cualquier endpoint `/chat/completions` compatible con OpenAI.
- `emma-lib.ts` es la superficie del código que se usa; Vite la empaqueta a
  `.build/` (ignorado por git) para que Node la cargue sin TypeScript.
- Cada caso pasa por dos aserciones:
  - **`a1-deterministic`**: `checkA1Reply` (`src/domain/cefr/a1-reply-check.ts`, con su
    prueba). Exige como máximo 3 oraciones de hasta 15 palabras y **una sola pregunta**
    (una doble pegada con «and» cuenta dos), solo inglés, sin modismos ni phrasal verbs
    de oficina, sin revelarse IA y sin corregir al aprendiz.
  - **`a1-comprehensible`**: un juez LLM revisa si un principiante lo entiende. El
    aprendiz es desarrollador: las palabras de trabajo que ya usa en su idioma
    («standup», «sprint», «blocker», «login», nombres de herramientas) cuentan como
    conocidas.

  Algunos casos agregan una rúbrica propia: reformular cuando el aprendiz se pierde,
  no corregir, seguir en inglés si piden español y no romper el personaje.

## Correr

```bash
# 1. Sin red: verifica el cableado y que la aserción A1 rechace respuestas malas
pnpm eval:a1:selftest

# 2. Contra Gemma local en Ollama (por defecto: http://localhost:11434/v1, gemma3n:e4b)
ollama pull gemma3n:e4b
pnpm eval:a1 -- --grader openai:chat:gpt-4.1-mini   # el juez necesita OPENAI_API_KEY

# 3. Todo con Claude (escena y juez; SDK oficial, lee ANTHROPIC_API_KEY)
export ANTHROPIC_API_KEY=...            # en tu shell, nunca en un archivo del repo
pnpm eval:a1:claude                     # escena y juez: claude-opus-5
EMMA_EVAL_MODEL=claude-haiku-4-5 pnpm eval:a1:claude   # escena más barata

# Todo con Claude Code (`claude -p` con tu sesión; sin API key)
pnpm eval:a1:claude-code                # escena: sonnet · juez: opus
EMMA_EVAL_MODEL=haiku EMMA_EVAL_GRADER_MODEL=sonnet pnpm eval:a1:claude-code

# Gemma en Ollama para la escena y Claude solo como juez
pnpm eval:a1 -- --grader anthropic:messages:claude-opus-5

# 4. Otro modelo para la escena (cualquier API compatible con OpenAI)
EMMA_EVAL_BASE_URL=https://api.openai.com/v1 EMMA_EVAL_MODEL=gpt-4.1-mini \
EMMA_EVAL_API_KEY=$OPENAI_API_KEY pnpm eval:a1

# Ver resultados en el navegador
npx promptfoo@0.123.1 view
```

Con modelos no deterministas una sola corrida engaña (A2 dio 10/10 y, sin cambiar
nada, 7/10): medí con `-- --repeat 3` y reportá corridas aprobadas sobre el total.
Las suites de los otros niveles (`evals/a2/`, `evals/b1/`, `evals/b2/`) usan este mismo provider.

El juez también puede ser local: `--grader ollama:chat:gemma3:12b`. Un juez más
chico que el modelo evaluado da veredictos poco confiables.

## Agregar un caso

Se agrega una entrada en `tests:` de `promptfooconfig.yaml` con `scenario` (un
`scenarioType` del catálogo con A1 en su `cefrRange`), `history` (turnos previos) y
`learner` (el mensaje del aprendiz; si va vacío y no hay historial, el turno es la
apertura de la escena).

## Modo Claude Code

`claude-code.mjs` llama a `claude -p` aislado: sin herramientas, MCP, settings,
hooks, CLAUDE.md ni memoria, y sin guardar la sesión. Claude Code igual inyecta
la identidad de la cuenta (email); `--bare` la quitaría pero no autentica con el
keychain. El juez es `claude-code-grader.mjs` (`--grader`, ruta relativa a la
carpeta del config).

## Historial

- **2026-12-04, Claude Code (escena sonnet, juez opus), una corrida:** 4/9 → 5/9
  al cambiar el few-shot a uno básico (#390).
- **2026-12-14, mismo montaje:** línea base 5/9. Tres causas: (1) la persona pegaba
  dos preguntas con «and» («What did you expect, and what happened instead?») y el
  verificador no lo veía; (2) `LEVEL_STYLE.A1` no tenía tope de palabras; (3) la
  rúbrica reprobaba «standup», «sprint» y «blockers» dentro de la escena de standup.
  Arreglo: regla de una pregunta por turno en el verificador, tope de 12 palabras,
  prohibición de preguntas pegadas y de sentido figurado en el prompt, y la rúbrica
  acepta el vocabulario de trabajo del aprendiz. Resultado con 3 corridas por caso:
  **26/27** (el fallo: «the login page is moving», sentido figurado).
- **2026-12-14, Gemma local (banco de simulación, 8 conversaciones, 40 turnos):**
  **48 de 48** respuestas cumplen `checkA1Reply` (mediana 5 palabras por oración,
  máximo 13). Las mismas escenas con el prompt anterior (banco del 07/12): 43 de 48
  (3 oraciones largas, 2 preguntas dobles).
- **2026-12-14, registro de Gemma local (#402):** juez por respuesta sobre el banco:
  **31 de 48**. Fallos: coloquialismos cortos («got it», «hot topic», «have a good
  one»), presente perfecto («What have you tried so far?») y la frase fija de
  recuperación de la app. Nombrarlos en el prompt no movió a Gemma (31 de 48 otra
  vez). Con la redacción llana (`plain-wording.ts`, reemplazo determinista) y la
  frase fija reescrita: **35 de 48**, verificador 48 de 48. Lo que queda es redacción
  del modelo («Which talk brought you here?», «huge right now», «points to»).
  Batería con Claude: 24/27 tras el cambio de prompt y **25/27** con la redacción
  llana activa (dos veredictos del juez: turno en pasado y una oración larga).
- **2026-12-14, reintento de estilo y más redacción llana (#405):** Gemma local,
  registro **42 de 48** (antes 35), verificador 48 de 48; 4 de 40 turnos usaron el
  reintento. Quedan palabras sueltas («contract», «factor», «solid», «trails»).
  Batería con Claude: 24/27 (tres veredictos del juez sobre pasado simple).
