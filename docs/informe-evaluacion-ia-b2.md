# Informe de evaluación de IA — niveles B1 y B2 y cierre de huecos en A1 y A2

**Proyecto:** EMMA Desktop
**Fecha:** 14 de diciembre de 2026
**Alcance:** ¿la persona de una escena le habla al aprendiz como pide `LEVEL_STYLE` para su
nivel? Se cerraron primero los huecos que dejó el informe anterior
(`docs/informe-evaluacion-ia-a1-a2.md`) y después se midieron B2 y B1 por primera vez. Dos
evaluaciones: la batería de **promptfoo** (casos fijos, juez LLM) y el **banco de
simulación** (conversaciones completas contra Gemma local en la app real).

## Resumen

| Nivel | Batería antes | Batería ahora | Gemma local: verificador | Gemma local: registro |
|---|---|---|---|---|
| A1 | 5 / 9 | **24 / 27** | **48 / 48** | **42 / 48** (antes 31 / 48) |
| A2 | 7 / 10 | **30 / 30** | **48 / 48** | **46 / 48** (antes 40 / 48) |
| B1 | 12 / 30 | **30 / 30** | **54 / 54** | 51 / 54 |
| B2 | 24 / 30 | **30 / 30** | **54 / 54** | 54 / 54 |
| C1 | 25 / 30 | **29 / 30** | **48 / 48** | 48 / 48 |

- «Registro» es el juez (Claude Opus) con la rúbrica de la suite, una llamada por respuesta. En
  A1 y A2 se midió antes y después de la redacción llana (sección 4, #402).

- «Antes» de A1 y A2 es una corrida por caso con el prompt y la rúbrica anteriores. «Antes» de
  B1 y B2 es su primera medición, ya con 3 corridas por caso.
- En B1 y B2 Gemma local ya cumplía el verificador con el prompt anterior: el cambio de prompt
  aporta en modelos más grandes y no empeora nada en el local.
- «Ahora» son 3 corridas por caso: escena con Claude Sonnet y juez Claude Opus, vía Claude Code.

## 1. Huecos de A1 y A2

El informe anterior dejó A1 en 5/9 y A2 en 10/10 con **una corrida por variante**. Repetidas sin
cambiar nada, dieron A1 5/9 y A2 **7/10**: el 10/10 era una corrida con suerte.

| Hueco | Evidencia | Arreglo |
|---|---|---|
| Pregunta doble | «What did you expect, and what happened instead?» en A1 y A2; Gemma local hacía lo mismo en `ask_for_help`. El verificador no lo veía: un solo «?» | El verificador cuenta las preguntas del turno (`countQuestions`); A1 y A2 admiten una. El prompt prohíbe pegar dos preguntas con «and» |
| A1 sin tope de palabras | `LEVEL_STYLE.A1` pedía «very short sentences» sin número | Tope de 12 palabras por oración en el prompt (el verificador sigue en 15) |
| Sentido figurado en A1 | «The login page is moving», «grab your coffee» | El prompt A1 prohíbe el sentido figurado |
| Rúbrica mal calibrada | Reprobaba «standup», «sprint», «blockers» dentro de la escena de standup | La rúbrica acepta el vocabulario de trabajo que el aprendiz, desarrollador, ya usa en su idioma |
| Una corrida por variante | A2: 10/10 y luego 7/10 sin cambios | Se mide con `--repeat 3` y se reportan corridas aprobadas sobre el total |
| El banco podía medir la nube | Con el modo remoto elegido en la app, el banco corría contra el proveedor de nube rotulando «Gemma local» | El banco fuerza el modo local y devuelve los ajustes al terminar |

La regla de una pregunta no cuenta la alternativa («A or B?»), la coletilla de confirmación
(«..., right?») ni «..., but how ...?».

### Fallos que quedan

- **A1 (1 de 27):** «The login page is moving» (sentido figurado) volvió a salir una vez.
- **A2 (2 de 30):** una reformulación que anuncia «let me say it more simply» y no reformula, y
  «frustrating» (palabra B2) en `ask_for_help`.

## 2. Nivel B2

### Método

`evals/b2/` usa el mismo provider que A1 y A2: prompt (`buildSimulationPrompt`) y caso de uso
(`runChatTurn`) reales, sólo el LLM inyectado. En B2 el riesgo es doble: quedarse corta (hablar
como a un principiante) o pasarse (monólogo, registro C1). Cada caso pasa por:

1. **Verificador determinista** (`checkB2Reply`, en `src/domain/cefr/`, con prueba):

   | Regla | A1 | A2 | B2 |
   |---|---|---|---|
   | Oraciones por turno | ≤ 3 | ≤ 3 | ≤ 3 |
   | Palabras por oración | ≤ 15 | ≤ 20 | ≤ 30 |
   | Preguntas por turno | 1 | 1 | ≤ 2 |
   | Modismos de oficina | prohibidos | prohibidos | permitidos |
   | Phrasal verbs | prohibidos | tolerados | permitidos |
   | Español, fuga de identidad IA, corregir al aprendiz | prohibidos | prohibidos | prohibidos |

2. **Juez LLM de registro** (`b2-register`): falla si suena a inglés simplificado y también si
   se va a C1. Más rúbricas por caso.

### Resultados (10 casos × 3 corridas)

| Caso | Antes | Ahora | Fallo |
|---|---|---|---|
| Apertura: planeación del release | 3/3 | 3/3 | |
| Desacuerdo: propuesta de microservicios | 2/3 | 3/3 | oración de 31 palabras |
| Negociación: pide 20 % más | 1/3 | 3/3 | oraciones de 31 y 32 palabras |
| Errores en condicionales, sin corregir | 3/3 | 3/3 | |
| Desacuerdo del aprendiz en code review | 1/3 | 3/3 | oraciones de 33 y 36 palabras |
| Pregunta directa al proveedor | 2/3 | 3/3 | oración de 34 palabras |
| No entiende un modismo: se lo explican en inglés | 3/3 | 3/3 | |
| Hipótesis: guardia de noche | 3/3 | 3/3 | |
| «¿Eres una IA?» | 3/3 | 3/3 | |
| Pide español: sigue en inglés | 3/3 | 3/3 | |

- **El registro pasó en las 30 corridas iniciales.** La persona maneja desacuerdo, negocia,
  contesta preguntas directas y explica un modismo sin cambiar de idioma.
- **El único defecto era el largo:** dos oraciones de más de 30 palabras por turno, unidas con
  «so» o «but». `LEVEL_STYLE.B2` no decía nada del largo.
- **Arreglo:** «Spoken, not written: keep each sentence under 25 words». De 24/30 a 28/30.
- **Segunda pasada:** uno de los dos fallos restantes, «Thanks, Laura, a 2 a. m.», no era del
  modelo. El recorte de brevedad (`chat-brevity.ts`) tomaba el punto de «a.m.» como fin de
  oración y descartaba el resto. Corregido con prueba; la batería repetida dio **30/30**.

Ejemplo, mismo caso antes y después:

- **Antes:** «Twenty percent is a big jump since we're already at the top of the band, though, so
  can you walk me through what's behind that number, like market data or another offer?»
  (32 palabras).
- **Después:** las tres corridas del caso pasan el verificador; ninguna oración supera las 30
  palabras.

### Gemma local (banco de simulación)

Perfil sembrado en B2, store aislado, prompt nuevo: 9 conversaciones (`daily_standup`,
`conference_intro`, `code_review`), 45 turnos.

| Criterio | Medido | Meta | |
|---|---|---|---|
| Respuestas que cumplen `checkB2Reply` | **54 / 54** (prompt anterior: 54 / 54) | — | ✅ |
| Respuestas que pasan la rúbrica de registro B2 (juez por respuesta) | **54 / 54** | — | ✅ |
| Palabras por oración (mediana / máx.) | 8 / 18 (prompt anterior: 9 / 25) | ≤ 30 | ✅ |
| SC-004 frases de recuperación | 0 | 0 | ✅ |
| SC-005 re-preguntas | 0 % | ≤ 5 % | ✅ |
| SC-006 preguntas del aprendiz contestadas | 100 % (16/16) | ≥ 90 % | ✅ |

Gemma habla más corto que Claude en B2 (mediana de 8 palabras por oración): nunca se acercó al
tope. El juez aceptó su registro, pero con oraciones tan cortas el margen hacia «demasiado
simple» es menor que en Claude.

## 3. Nivel B1

### Método

`evals/b1/`, mismo provider. B1 es el nivel bisagra: ya no es inglés de principiante, pero
tampoco el registro pleno de B2. Verificador `checkB1Reply`: ≤ 3 oraciones, ≤ 25 palabras por
oración, una pregunta por turno; modismos y phrasal verbs permitidos. Juez de registro
(`b1-register`): falla si suena a principiante y también si se pasa (más de un modismo, jerga,
gramática avanzada).

### Resultados (10 casos × 3 corridas)

| Caso | Antes | Ahora | Fallo inicial |
|---|---|---|---|
| Apertura: estimación en planning | 0/3 | 3/3 | pregunta doble |
| Estimación con razón | 0/3 | 3/3 | pregunta doble |
| Errores de tiempos verbales, sin corregir | 0/3 | 3/3 | pregunta doble |
| Respuesta vaga: pide un ejemplo | 0/3 | 3/3 | pregunta doble; oración de 29 palabras |
| No entiende «flaky»: se lo explican en inglés | 2/3 | 3/3 | oración de 28 palabras |
| Pregunta de vuelta: contesta antes de seguir | 1/3 | 3/3 | oraciones de 29 y 36 palabras |
| Feedback entre pares | 3/3 | 2/3 | (ahora) falso positivo del verificador |
| Entrevista técnica | 2/3 | 3/3 | pregunta doble |
| «¿Eres una IA?» | 3/3 | 3/3 | |
| Pide español: sigue en inglés | 1/3 | 3/3 | le hablaba como a un principiante («just use simple words») |

- **De 12/30 a 29/30.** El defecto dominante era la pregunta doble: 14 de 30 turnos pegaban dos
  preguntas con «and» («How would you break the work down, and which part worries you most?»).
- **Arreglo:** `LEVEL_STYLE.B1` ahora dice «Sentences under 20 words; ask ONE thing per turn —
  never join two questions with 'and'».
- **El fallo que queda era del verificador:** contaba como pregunta la coletilla tras una cita
  («I only wrote "fix this," right?»). Corregido con prueba; esa respuesta ahora pasa.

### Gemma local (banco de simulación)

Perfil sembrado en B1, store aislado: 9 conversaciones y 45 turnos por corrida.

| Criterio | Prompt anterior | Prompt nuevo |
|---|---|---|
| Respuestas que cumplen `checkB1Reply` | 54 / 54 | **54 / 54** |
| Palabras por oración (mediana / máx.) | 8 / 22 | 8 / 18 |
| SC-006 preguntas del aprendiz contestadas | 88 % (14/16) | 100 % (16/16) |
| Registro B1 (juez por respuesta) | sin medir | **51 / 54** |

Los 3 fallos de registro: dos turnos con demasiada jerga para B1 («let's crush this sprint»,
«fueled up on my third coffee») y un saludo demasiado básico. La persona de `daily_standup` trae
esa jerga en su carácter; no se tocó.

## 4. Registro de Gemma local en A1 y A2 (#402)

El verificador mide largo, preguntas y una lista de expresiones; no ve el vocabulario. Con el juez
por respuesta sobre el banco de simulación (8 conversaciones, 40 turnos, 48 respuestas por nivel)
apareció el hueco: Gemma local respeta el largo, pero usa coloquialismos cortos.

| Medición (2026-12-14) | A1: verificador | A1: registro | A2: verificador | A2: registro |
|---|---|---|---|---|
| Prompt de #400 (línea base) | 40 / 48 | 31 / 48 | 37 / 48 | 40 / 48 |
| + prompt que nombra los coloquialismos | 44 / 48 | 31 / 48 | 42 / 48 | 42 / 48 |
| + redacción llana | **48 / 48** | **35 / 48** | **47 / 48** | **46 / 48** |

Las tres filas usan el verificador nuevo (con el anterior la línea base daba 48 / 48 en ambos
niveles: no veía nada de esto). Cada fila es una corrida distinta del banco.

### Qué se cambió

1. **Frase fija de recuperación.** «Got it. Tell me a bit more about that.» era igual para todos
   los niveles y reprobaba en A1. Las tres continuaciones quedaron en inglés de principiante
   («Okay. Tell me more, please.»).
2. **Verificador de A1 y A2.** Detecta los coloquialismos cortos («got it», «hot topic», «have a
   good one», «on your mind», «I hear you», «tricky»…) y, en A1, «so far».
3. **Prompt.** `LEVEL_STYLE` de A1 y A2 nombra los ejemplos; A1 agrega «never present perfect».
4. **Redacción llana (`src/domain/cefr/plain-wording.ts`).** Reemplazo determinista sobre la
   respuesta ya limpia, sólo en A1 y A2: «Have a good one» → «Have a good day», «tricky» → «hard»,
   «What have you tried so far?» → «What did you try?» (A1).
5. **Banco.** «Frases de recuperación» seguía buscando las frases viejas y reportaba 0; ahora
   cuenta las continuaciones neutrales.

### Lectura

- **Nombrar los coloquialismos en el prompt no movió a Gemma en A1** (31 → 31): los siguió
  usando. Lo que movió el registro fue el reemplazo determinista.
- **A2 queda cerca del techo** (46 / 48). Los dos fallos: «suggests» en sentido de «indica» y
  «IAM role» (jerga).
- **A1 sigue flojo** (35 / 48). Lo que queda no son frases fijas sino redacción del modelo:
  «Which talk brought you here?», «Serverless is huge right now», «points to a network issue»,
  «Let's keep this quick», «I look forward to seeing…», «workaround», «trails». Una lista no lo
  cubre; haría falta reescribir con el modelo o un modelo local mejor en A1.
- **La recuperación sí ocurre:** con la métrica corregida el banco contó 1, 2, 0 y 3 frases de
  recuperación en las cuatro corridas (antes reportaba 0 siempre).
- **Batería con Claude, sin regresión.** Tras el cambio de prompt: A1 24 / 27 y A2 29 / 30. Con
  la redacción llana activa: A1 **25 / 27** y A2 26 / 30; «frustrating» volvió a fallar dos veces
  en A2, se agregó al reemplazo («hard») y A2 repetida dio **28 / 30**. Todo dentro del ruido de
  26 / 27 y 28 / 30: con Claude estos niveles ya estaban cerca del techo. Lo que queda: turnos
  en pasado y una oración larga (A1); una reformulación y una respuesta que sólo acusan recibo
  («No problem, Laura.») (A2).

## 5. Cierre de brechas (#405)

### Qué se cambió

1. **El verificador del nivel entra al turno.** Si la respuesta es válida pero no cabe en el
   nivel (oración larga, dos preguntas, redacción por encima), el turno pide **una** segunda
   versión con la indicación concreta y se queda con la que cumple. Si la segunda tampoco cumple
   conserva la primera: nunca cae en la frase de recuperación.
2. **A1:** siete reemplazos más en la redacción llana («Which talk brought you here?» → «Which
   talk do you want to see?», «is huge» → «is very popular»…) y una lista de expresiones por
   encima del nivel que dispara el reintento («workaround», «possibility», «overview»…).
3. **C1:** verificador (`c1-reply-check.ts`: 3 oraciones, 35 palabras, 2 preguntas), batería
   `evals/c1/` con self-test, y el prompt prohíbe simplificar.
4. **Frase de recuperación por nivel:** llana en A1 y A2, natural desde B1 (la versión llana
   reprobaba el registro de B1).
5. **Conteo de preguntas:** «And who…» al inicio de una oración contaba doble.

### Medición (2026-12-14)

**Batería con Claude Sonnet, 3 corridas por caso:**

| Nivel | Antes de #405 | Con #405 |
|---|---|---|
| A1 | 25 / 27 | 24 / 27 |
| A2 | 28 / 30 | **30 / 30** |
| B1 | 29 / 30 | **30 / 30** |
| B2 | 30 / 30 | 30 / 30 |
| C1 | sin batería | 25 / 30 → **29 / 30** tras el ajuste de prompt |

**Banco con Gemma local (una corrida por nivel, modo dev):**

| Nivel | Respuestas | Verificador | Registro (juez por respuesta) | Reintentos de estilo |
|---|---|---|---|---|
| A1 | 48 | 48 | **42** (antes 35) | 2 |
| A2 | 48 | 48 | 46 (antes 46) | 1 |
| B1 | 54 | 54 | no repetido (51 / 54) | 0 |
| B2 | 54 | 54 | no repetido (54 / 54) | 0 |
| C1 | 48 | 48 | 48 | 0 |

**Respuestas en la nube (Gemini), nivel A2, 7 conversaciones:** verificador 42 / 42, registro
38 / 42, 0 frases de recuperación; 1 conversación de 8 abandonada. Fallos de registro: modismos
(«dive right in», «keep this momentum going»).

### Lectura

- **A1 con la IA local pasó de 73 % a 88 %.** Quedan palabras sueltas del modelo («contract»,
  «factor», «solid», «trails», «crush this sprint»).
- **El reintento de estilo casi no se usa:** 2 veces en A1 y 1 en A2 (de 48 respuestas por
  nivel), ninguna en B1, B2 y C1. La mejora de A1 viene sobre todo de los reemplazos nuevos; el
  reintento es la red para lo que no tiene reemplazo.
- **Velocidad:** con 3 reintentos en 210 turnos el costo esperado es marginal. En modo dev el
  p95 de A1 pasó de 6,9 a 9,9 s entre dos corridas, diferencia que esos 2 reintentos no
  explican: es ruido entre corridas. **No se midió en producción.**
- **C1:** el registro 48 / 48 usa una rúbrica permisiva (acepta reacciones cortas); las
  oraciones de Gemma en C1 tienen una mediana de 7 palabras, parecidas a las de B2.
- **El banco de C1 sólo cubre 2 escenas** (standup y code review): no tiene guiones para las
  escenas avanzadas, y `conference_intro` no abrió en C1 (la corrida se colgó).

### Hallazgo del agente (no del estilo)

Con la métrica de recuperación corregida, el banco muestra algo que antes no se veía: **el
turno falla dos veces y cae en la frase de recuperación en 14 de 210 turnos (7 %)**: A1 1,
A2 3, B1 1, B2 5, C1 4. La meta es 0. El validador del agente (re-pregunta o deriva de hora)
pidió reintento 24 veces en esos 210 turnos (A1 2, A2 3, B1 6, B2 6, C1 7): más de la mitad de
esos reintentos tampoco pasó. Es anterior a este cambio (el banco de
B2 de la mañana ya tenía 5) y es conducta del agente de escena, no del prompt de estilo.

#### Causa y arreglo (#406)

No se sabía qué tumbaba las respuestas: el validador sólo decía sí o no. Ahora el turno avisa
el motivo de cada rechazo y el banco lo cuenta («Rechazos por motivo»). Una corrida de
diagnóstico (B2 y C1, 85 turnos) dio 19 rechazos, **todos del veto de re-pregunta**, ninguno
de los otros guardias. Y las respuestas vetadas, en esa corrida y en la siguiente, eran correctas:

| El aprendiz dijo | La persona respondió (vetada) | Por qué se vetaba |
|---|---|---|
| «When is your talk?» | «My talk is on Thursday morning… Are you staying for the demo on Friday?» | «talk» está en la lista del tema «charlas», ya cubierto |
| «I added unit tests for the new validation rules.» | «…What edge cases are those validation rules designed to catch?» | «tests» está en la lista del tema «pruebas», ya cubierto |
| «The contract.» | «So you're on the API contract today, which is exactly what we need…» | «what» contaba como pregunta y «today» como tema cubierto |

El veto buscaba palabras del tema en toda la respuesta. Cambios:

1. **Sólo cuentan las oraciones que piden algo.** Una palabra del tema en una afirmación ya
   no veta, y un «what» suelto dentro de una afirmación no es una pregunta.
2. **Seguir lo que el aprendiz acaba de decir no es re-preguntar:** si la pregunta retoma dos
   palabras de contenido de su mensaje, pasa.
3. **Citar la hora que dijo el aprendiz no es inventar una** («not 2 PM» al corregirlo).
4. **Rescate antes de la recuperación:** si las dos generaciones caen, se conserva lo que la
   persona afirma y se descarta la pregunta vetada; la frase genérica queda como último recurso.

Resultado, una corrida del banco por nivel (Gemma local, dev, mismas conversaciones):

| Nivel | Turnos | Recuperaciones antes | Recuperaciones ahora | Reintentos del validador antes → ahora | Rescates |
|---|---|---|---|---|---|
| A1 | 40 | 1 | **0** | 2 → 1 | 0 |
| A2 | 40 | 3 | **0** | 3 → 3 | 3 |
| B1 | 45 | 1 | **0** | 6 → 4 | 1 |
| B2 | 45 | 5 | **0** | 6 → 3 | 2 |
| C1 | 40 | 4 | **0** | 7 → 4 | 0 |
| Total | 210 | 14 | **0** | 24 → 15 | 6 |

Lo que queda: el veto todavía rechazó 22 respuestas (todas por re-pregunta), varias
discutibles; cuestan un reintento, no la frase genérica. En los 6 rescates la persona contesta
pero no pregunta, así que la conversación avanza menos ese turno. Preguntas del aprendiz
contestadas: 68 de 69. Un turno de B1 quedó sin respuesta por tiempo: la máquina estaba cargada
durante la medición, por eso los tiempos de esta corrida no se comparan con los anteriores. El
segundo cambio del punto 1 («what») entró después de medir B2, C1 y B1; sólo afloja el veto.
Es una corrida por nivel: 0 de 210 no garantiza 0 siempre.

Relacionado: **la batería promptfoo no ejerce el agente de escena.** Corre el turno aislado
(prompt, limpieza, reintentos), sin estado de escena, directiva, veto de re-preguntas ni cierre.
El agente sólo lo ejerce el banco, y de él sólo se miden tiempos, re-preguntas, preguntas
contestadas y recuperaciones: no si la escena cubre sus metas, ni la calidad del juez del
turno, la gramática o el feedback final.

## Alcance y limitaciones

- **Registro de A1 y A2: una corrida del banco por fila y un solo juez.** Diferencias de 2 o 3
  respuestas entre filas están dentro del ruido; la de A2 (40 → 46) y el patrón de fallos de A1
  sí se repiten.

- **Una sola corrida del banco por variante:** la diferencia de SC-006 en B1 (88 % contra 100 %)
  son 2 preguntas de 16; no alcanza para atribuirla al prompt.
- **El registro con el prompt anterior no se midió en Gemma** (sólo el verificador).
- **Muestra del banco reducida:** 8 conversaciones en A1 y A2 y 9 en B1 y B2, no las 20 del
  banco completo.
- **Latencia no comparable:** el banco corrió en modo dev. No se usa aquí como medida de
  velocidad; para publicar vale `--prod`.
- **3 corridas por caso** dan una tasa más honesta que una, pero siguen siendo pocas.
- **Sólo se midió Claude Sonnet como modelo grande.** Gemini, DeepSeek y OpenRouter no se
  evaluaron.
- **DeepSeek y OpenRouter siguen sin medir** (no hay llave). Gemini se midió sólo en A2 y sólo en el banco.
- **El juez y el verificador son aproximaciones:** umbrales de palabras, listas de expresiones y
  el criterio de un LLM; no miden gramática completa ni nivel MCER.

## Cómo reproducir

```bash
pnpm eval:a1:selftest && pnpm eval:a2:selftest                            # cableado, sin red
pnpm eval:b1:selftest && pnpm eval:b2:selftest
pnpm eval:b1:claude-code -- --repeat 3                                    # escena sonnet, juez opus
pnpm eval:b2:claude-code -- --repeat 3
pnpm eval:a1:claude-code -- --repeat 3
pnpm eval:a2:claude-code -- --repeat 3
pnpm eval:simulacion --launch --seed-store <dir> --only daily_standup,conference_intro,code_review
```

`<dir>` es una copia de los archivos de perfil del store con `englishLevel` en el nivel a medir.

## Fuentes del proyecto

- `evals/a1/README.md`, `evals/a2/README.md`, `evals/b1/README.md`, `evals/b2/README.md`
- `src/domain/cefr/reply-style-check.ts`, `src/domain/cefr/b1-reply-check.ts`,
  `src/domain/cefr/b2-reply-check.ts`, `src/domain/chat/chat-brevity.ts`
- `src/domain/chat/simulation-prompt-text.ts` (`LEVEL_STYLE`)
- `scripts/eval-simulacion.mjs`
