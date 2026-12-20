# Informe — verificación formal de EMMA con TLA-ts

Fecha: 2026-12-19 · Rama: `feat/tla-ts-onboarding` · Herramienta: `tla` 0.0.22 (fijada en `package.json`)

## Resumen

Se modelaron **7 flujos** de EMMA con [TLA-ts](https://tla-ts.com) y se verificaron
**58 propiedades** por exploración exhaustiva de estados. Resultado: **13 defectos
reales** en 5 flujos, ninguno crítico. Los más relevantes para el aprendiz:

1. **Repaso SRS:** al cambiar de modo, una tarjeta ya respondida reaparece el mismo día y sube dos cajas.
2. **Turno de chat:** la lección final puede no contar los errores del último turno, y un aprendiz puede aprobar o promover con menos errores de los reales.
3. **Progresión:** si la app se cierra en medio de una promoción, se pierden las 3 sesiones aprobadas.

Onboarding y la sesión de ejercicios cumplen todas sus propiedades.

**Estado: los 13 defectos están corregidos**, además del riesgo latente de los
ejercicios y del código muerto del onboarding (ver [Correcciones](#correcciones)).
Los 7 modelos salen con código 0 contra el código corregido.

La tabla siguiente muestra la verificación original, antes de corregir.

| Flujo | Modelo | Propiedades | Estados distintos | Tiempo | Veredicto |
|---|---|---:|---:|---:|---|
| Onboarding conversacional | `agentic-onboarding.tla.ts` | 7 | 1 127 | 3 min | Cumple |
| Sesión de ejercicios | `practice-path.tla.ts` | 9 | 5 466 | 4 min | Cumple (1 riesgo latente) |
| Gamificación (XP, racha, logros) | `gamification.tla.ts` | 11 | 5 825 | 2,5 min | Cumple; 2 defectos con entorno adverso |
| Actualización desde la app | `app-update.tla.ts` | 5 | 594 | 13 s | **3 defectos** |
| Progresión de nivel | `level-progression.tla.ts` | 6 | 370 (sin cortes) | 5 s | **2 defectos** |
| Repaso SRS | `srs-review.tla.ts` | 10 | 4 129 (corregido) | 3 min | **3 defectos** |
| Turno de chat y cierre de escena | `chat-turn.tla.ts` | 10 | 12 394 | ~6 min por propiedad | **4 defectos** |

Antes de corregir, `pnpm models:check` fallaba (código 12) en los modelos con
defectos abiertos: las propiedades no se debilitaron para que pasen.

## Correcciones

Cada corrección siguió el Artículo 1: primero una prueba vitest que reproduce la
traza del modelo y falla, después el arreglo, y al final el modelo ajustado al
código corregido, sin debilitar propiedades. Las pruebas de mutación siguen
detectando la regla rota.

| # | Corrección | Dónde | Modelo tras corregir |
|---|---|---|---|
| 1, 2 | La cola se arma con `poolForMode`, que excluye las tarjetas ya respondidas. La fecha prometida se calcula con la tarjeta que devuelve `answerCard` (`daysUntilNextReview`). El selector descuenta las tarjetas respondidas (`countDueByMode` con `answeredIds`). `nextReviewInDays` se eliminó. | `src/domain/srs/review-mode.ts`, `recall-check.ts`, `src/components/practice/srs-review.tsx` | 11 propiedades, 32 507 estados, 46 min con la máquina cargada |
| 3 | `isTeachableCard` filtra **antes** de cortar al tope. | `src/application/srs/review-session-use-case.ts` | ídem |
| 4 | Registro de gramática (`createGrammarLedger`): al cerrar, la lección espera los chequeos en cola, con un tope de 20 s. | `src/components/chat/grammar-ledger.ts`, `use-finish-session.ts`, `use-end-session.ts` | 567 estados, 53 s |
| 5 | `canSendTurn`: no se envían turnos mientras se cierra; el composer se oculta. | `src/domain/chat/turn-gate.ts`, `use-chat-session.ts`, `chat-pane.tsx` | ídem |
| 6 | `acceptsReply`: se descarta una respuesta que llega con la escena cerrada. | `turn-gate.ts` | ídem |
| 7 | `recastForTurn`: la corrección pendiente guarda su turno y solo se usa en el siguiente. | `src/domain/chat/recast.ts` | ídem |
| 8, 9 | Promoción a prueba de cortes. Se guarda la intención (`pendingFrom`) antes de escribir el perfil y archivar. La recuperación es idempotente al evaluar y **al arrancar la app** (`recover`). `pendingPromotionFrom` valida el dato leído (Artículo 4). | `src/application/progression/evaluate-progression-use-case.ts`, `src/domain/progression/progression-state.ts`, `src/interface/emma-runtime.ts` | 5 480 estados, 2,5 min; sin doble promoción |
| 10, 11 | Estado `idle / downloading / installing`, que sigue en `installing` durante el recambio. Toda búsqueda y descarga, incluida la del timer de arranque, pasa por `canStartCheck` y `canStartDownload`. | `main/services/auto-update.ts`, `src/domain/updates/update-guards.ts` | 394 estados, 9 s |
| 12 | El timer vuelve a leer «buscar al abrir» al disparar (`shouldRunStartupCheck`). | ídem | ídem |
| 13 | `best` cuenta todos los días registrados, así que un retroceso del reloj no revoca logros. Al pasar el tope, el historial se compacta (`compactEvents`, con `count` validado) en vez de descartarse. | `src/domain/gamification/daily-streak.ts`, `xp-event.ts`, `src/infrastructure/persistence/gamification-repository.ts` | 1 475 estados, 1 min 47 s, con un reloj que retrocede |
| Latente | `restartWithFailed` sin fallos devuelve el mismo estado. | `src/domain/exercises/drill-session.ts` | 5 466 estados, 5 min, sin la guarda de la UI |
| Código muerto | Se borraron `OnboardingStateEngine`, el colector por pasos, `comprehend` y sus pruebas. | `src/application/onboarding/`, `src/domain/onboarding/` | — |

Pruebas que cambiaron de contrato (Artículo 7):

- `practica-dinamica.test.tsx`: ahora comprueba `daysUntilNextReview` y que el filtro esté en el caso de uso.
- `gamification-repository.test.ts`: «conserva sólo los eventos más recientes» se reemplazó por «conserva XP y actividades al compactar».
- `drill-session`: sin fallos ya no reinicia la ronda.

Riesgos que quedan:

- Si un chequeo de gramática tarda más de 20 s, la lección sale sin esos errores. Es a propósito: así el cierre no se cuelga.
- Con un historial de gamificación muy largo, la compactación puede quedar por encima del tope. Crece con días × tipos de actividad.
- `level` y `streak` de la progresión se leen del almacén sin Zod, igual que antes. Solo `pendingFrom` se valida.
- El aviso «Scene complete — Emma is preparing your lesson…» también aparece al terminar antes de tiempo. Es texto que ya existía.

## Método

1. Leer el código **y sus callers reales**, para modelar lo que de verdad corre.
2. Escribir `models/<flujo>.tla.ts`. El modelo importa las reglas puras del dominio sin copiarlas. Las variables `let` son el estado y cada acción es un tramo entre `await`, un evento o un clic.
3. Acotar los valores con uniones de literales para que el espacio de estados sea finito.
4. Escribir las propiedades desde la intención documentada y las pruebas existentes: invariantes, reglas de paso `@always` y vivacidad `@eventually`. La vivacidad solo lleva `@fair` cuando el sistema lo garantiza.
5. Ante cada violación, mapear la traza al código y clasificarla: defecto real o modelo mal escrito. Dos contraejemplos resultaron errores del modelo y se corrigieron; los dos se documentan.
6. **Prueba de mutación** por modelo: se rompe una regla en una copia y se confirma que alguna propiedad la detecta. Las 7 mutaciones fueron detectadas.

## Defectos encontrados

Todos están corregidos (ver [Correcciones](#correcciones)). Cada uno trae la secuencia
que lo reproducía.

| # | Flujo | Defecto | Dónde | Probabilidad | Impacto |
|---|---|---|---|---|---|
| 1 | SRS | Al cambiar de modo, una tarjeta ya respondida reaparece y se puede responder de nuevo el mismo día (sube dos cajas) | `srs-review.tsx`: las tres colas se cargan al montar; `changeMode` no recarga | Alta (basta cambiar de modo) | Programa de repaso inflado |
| 2 | SRS | «Vuelve en N días» promete un intervalo distinto al que se guarda (mismo origen que el 1) | `srs-review.tsx:grade`: `nextReviewInDays` sobre la copia vieja | Alta, tras el 1 | Mensaje falso |
| 3 | SRS | El selector cuenta tarjetas que la pantalla descarta. Con 15 o más reformulaciones en caja 1, una tarjeta válida nunca se muestra | `review-session-use-case.ts:startReviewSession` corta al tope (`slice`) **antes** de que la UI filtre con `isTeachableCard` | Media | «Text (N)» con «No cards due today» |
| 4 | Chat | La lección no cuenta los errores del último turno si su gramática sigue en cola al cerrar | `use-finish-session.ts:finish` usa `errors` del render; `bufferGrammar` corre después | Media | **Puede aprobar o promover con menos errores** |
| 5 | Chat | El composer sigue activo mientras se genera la lección; un turno enviado ahí queda fuera de la lección | `chat-pane.tsx` muestra `Composer`; `use-chat-session.ts:send` no comprueba `end.running` | Media | Lección incompleta |
| 6 | Chat | Llega una respuesta de EMMA con la escena ya cerrada | Guarda de `send` (`busy \|\| sceneComplete`) solo al iniciar el turno | Baja | Mensaje fuera de escena |
| 7 | Chat | El recast corrige una línea de hace dos turnos | `use-chat-session.ts`: `pendingRecast` y `.then` de `bufferGrammar` | Baja | Corrección desfasada |
| 8 | Progresión | Si la app se cierra entre `upsert` y `setEnglishLevel`, la racha queda en 0 y el nivel no sube: se pierden 3 aprobados | `evaluate-progression-use-case.ts:execute`: tres escrituras sin recuperación | Baja | El aprendiz repite 3 sesiones |
| 9 | Progresión | Con un corte antes de archivar, quedan activas conversaciones del nivel superado. En B2 → C1 no se repara nunca | `EvaluateProgressionUseCase.applyPromotion` | Baja | Historial mezclado |
| 10 | Actualización (macOS) | Durante el recambio de la `.app`, el timer de arranque (15 s) reaparece «Update» y permite una segunda descarga | `main/services/auto-update.ts`: `downloading = false` antes de `await installDmg`; `scheduleStartupCheck` no mira `isUpdateBusy` | Baja | Recambio concurrente |
| 11 | Actualización | La UI muestra «error» o «available» con el recambio en marcha (mismo origen que el 10) | Ídem | Baja | Estado engañoso |
| 12 | Actualización | Apagar «buscar al abrir» en los primeros 15 s no cancela la búsqueda de arranque | `scheduleStartupCheck` lee `autoCheck` una sola vez | Baja | Contradice la preferencia |
| 13 | Gamificación | Si el reloj retrocede, se pierde un logro y se vuelve a celebrar. Al recortar el historial a 20 000 eventos bajan XP y logros | `daily-streak.ts:streakFrom` filtra `d <= today` también para `best`; `gamification-repository.ts` hace `slice(-MAX_STORED_EVENTS)` | Muy baja | Retroceso visible |

Hallazgos que no son defectos:

- **Onboarding:** hay como mucho 8 turnos, así que el tope de 12 nunca actúa. Si se sube el tope de intentos a 3 por campo, el de turnos corta antes de tiempo; el verificador lo demostró.
- **Onboarding:** `OnboardingStateEngine` está cableado en `emma-runtime.ts`, pero nadie lo usa. Es código muerto.
- **Ejercicios:** `restartWithFailed` llama a `startDrill(..., round + 1)` sin `sourceIndexes`. Hoy no se puede alcanzar, porque la UI solo ofrece repetir si hubo fallos. Si esa rama se habilita desde la ronda 2, los fallos llegarían a Repaso apuntando a ítems equivocados.
- **Ruta de escenarios:** quedó fuera del modelo porque no guarda estado que evolucione; conviene cubrirla con pruebas de propiedades. Queda una pregunta abierta: `recommendNext` no mira las lecciones pendientes, ¿puede recomendar un escenario que `scenario-gate` bloquea?

## Detalle por flujo

### Onboarding conversacional — cumple

Se modeló `runAgenticOnboarding`, el que usa la app; cada turno es una acción. El
verificador prueba toda extracción del LLM (el dato, ruido de una letra o nada), el
rescate estricto y cualquier perfil a medio llenar. Propiedades que se cumplen:

- solo se completa con los 4 campos obligatorios;
- ningún campo se pregunta más de 2 veces;
- un campo abandonado no se vuelve a preguntar;
- un dato capturado no se pierde;
- terminar sin completar implica un campo abandonado;
- el tope de 12 turnos nunca corta;
- el onboarding siempre termina, suponiendo que el aprendiz responde.

El primer contraejemplo fue un error del modelo, ya corregido. Un campo abandonado puede capturarse después, y eso está bien.

### Sesión de ejercicios — cumple

Se usan las funciones reales de `drill-session.ts`, llamadas desde
`exercise-drill.tsx`. Propiedades que se cumplen:

- cada ítem se cuenta una vez;
- como mucho 2 intentos por ítem;
- un «casi» da una segunda oportunidad;
- la respuesta solo se muestra después de intentar;
- el resumen es coherente;
- los fallos apuntan al ítem original;
- la repetición trae exactamente los fallados;
- la sesión siempre llega al resumen.

5 466 estados, profundidad 23.

### Gamificación — cumple

El modelo replica `awardXp` con las funciones reales del dominio. Propiedades que se
cumplen:

- el nivel corresponde a la curva;
- la meta diaria cuenta solo lo de hoy;
- la racha se reinicia tras un día sin práctica;
- el «+X XP» coincide con su desglose;
- cada logro se celebra una vez;
- el XP nunca baja;
- los logros no se revocan;
- la racha sube como mucho 1 por paso.

El defecto 13 apareció en dos variantes con el entorno adverso (reloj que retrocede, tope de historial reducido).

### Actualización desde la app — 3 defectos

Cada acción es un tramo del proceso principal (`main/services/auto-update.ts`) o un
evento del updater. Las decisiones (`resolveUpdateAction`, `resolveInstallMethod`,
`isUpdateBusy`) se importan del dominio.

Se cumplen:

- nunca se instala sin una descarga completa;
- «Checking…» siempre termina.

Fallan `oneUpdateAtATime`, `busyWhileWorking` y `startupRespectsPrefs`, que son los defectos 10 a 12.

El primer contraejemplo, dos búsquedas simultáneas, fue un error del modelo: electron-updater 6.8.9 reutiliza la búsqueda en curso.

### Progresión de nivel — 2 defectos

Flujo: `use-finish-session.ts`, luego `EvaluateProgressionUseCase.execute`, con tres
escrituras separadas y un posible cierre de la app entre ellas.

Sin cortes se cumplen:

- el nivel nunca baja ni salta;
- la racha sigue el veredicto;
- solo se archiva al promover.

Con cortes aparecen los defectos 8 y 9. `nextState` es privado y se replicó línea a línea, así que hay que mantenerlo a mano.

### Repaso SRS — 3 defectos

Caller único: `srs-review.tsx`, que usa `startReviewSession` y `answerCard`.

Se cumplen:

- las cajas van de 1 a 5;
- la cola nunca muestra reformulaciones y va ordenada por caja;
- se respeta el paso Leitner (acierto +1, fallo a la caja 1);
- abre en un modo con tarjetas vencidas.

Fallan `selectorTellsTruth` (defecto 3), `onlyDueCardsAreAnswered` (defecto 1) y `promiseMatchesSchedule` (defecto 2). Con las dos correcciones aplicadas en una copia, todo se cumple: 4 129 estados.

### Turno de chat y cierre de escena — 4 defectos

Cada tramo entre `await` de `use-chat-session.ts:send` es una acción, junto con el juez
tardío, la gramática diferida (cola FIFO), la lección y el cierre automático
(`setTimeout` de 2,5 s). Las ramas de `runChatTurn` están espejadas.

Se cumplen:

- como mucho 2 llamadas al LLM y un solo tipo de reintento por turno;
- un solo turno en vuelo;
- turnos dentro del presupuesto más la gracia;
- una respuesta por turno;
- el respaldo nunca pregunta;
- la escena siempre termina.

Fallan los defectos 4 a 7.

## Límites

- **Un resultado verde vale solo dentro de las cotas del modelo**: pocos valores, pocos ítems, días 0 a 3. No es una prueba para tamaños arbitrarios.
- **Los modelos replican la orquestación.** Las reglas del dominio se importan reales, pero los casos de uso `async` se reescriben como acciones, porque TLA-ts no llama funciones `async`. Si el caso de uso cambia, el modelo hay que actualizarlo a mano.
- **Límites de TLA-ts 0.0.22:**
  - no puede llamar funciones guardadas en objetos `const` dentro de `@always`;
  - el estado de un módulo importado no aparece con nombre en la traza;
  - el archivo completo se corta en la primera violación (con `-continue` sigue).
  - Node avisa que el archivo no se declara como módulo, pero no afecta.
- **Costo:** de 5 s a 4 min por modelo; chat tarda unos 6 min por propiedad. Todo junto supera los 15 min en un solo hilo.

## Recomendación

1. **Hecho:** los 13 defectos están corregidos con TDD y los modelos pasan.
2. **No meter `models:check` en el gate todavía.** Es lento (SRS tardó 46 min con la máquina cargada) y la herramienta es 0.0.x. Mejor:
   - correrlo a mano o en un workflow de CI aparte, no bloqueante;
   - sumar al gate solo los modelos rápidos (actualización 9 s, chat 53 s), como señal;
   - reducir las cotas de SRS para usarlo como señal.
3. **Ruta de escenarios:** pruebas de propiedades sobre `recommendNext` y `scenario-gate`, para cerrar la pregunta abierta.
4. **Hecho:** `OnboardingStateEngine` se borró.

## Cómo reproducir

```bash
pnpm install
pnpm exec tla models/<flujo>.tla.ts -noTE   # un modelo
pnpm models:check                           # todos
```
