# STATUS — estado verificado

Lo imprime el hook `SessionStart`. Sirve para no releer el repo entero para responder
"¿esto anda?". Se actualiza cuando cambia el veredicto, no en cada commit. **Sólo va lo
verificado con un comando**; lo que se supone va en "deuda conocida".

- **Fecha del último gate completo:** 2026-12-15 (macOS local, rama `fix/repaso-con-audio-hallazgos` sobre `main` en `059bdd9`; 3 175 pruebas)
- **Rama:** `main`
- **Veredicto:** VERDE (`pnpm gate`)
- **Forja:** https://github.com/raalzate/emma-desktop — `main` protegida (PR + check `gate`, aplica a admins)
- **v0.14.0 en preparación** (#392, #393, #394, #396, #397, #398, #400, #402, #405): actualización desde la app,
  DeepSeek y OpenRouter como nubes, «Ask EMMA» en el submenú de Practice, sello de privacidad y
  estilo por nivel.
- **Estilo por nivel (2026-12-14, #397, #398 y #400):** batería promptfoo con 3 corridas por caso
  (escena Sonnet, juez Opus): A1 25/27, A2 28/30, B1 29/30, B2 30/30 (primera medición de B1 y
  B2). Banco con Gemma local, store aislado, modo dev: 48/48 (A1), 48/48 (A2), 54/54 (B1) y
  54/54 (B2) respuestas cumplen el verificador de su nivel; registro con juez por respuesta:
  B1 51/54, B2 54/54.
- **Registro de Gemma local en A1 y A2 (2026-12-14, #402):** juez por respuesta, una corrida del
  banco: A1 31/48 → **35/48**, A2 40/48 → **46/48** con la redacción llana
  (`plain-wording.ts`); verificador nuevo 48/48 (A1) y 47/48 (A2). A1 sigue flojo: lo que queda
  es redacción del modelo, no frases fijas. Cerrado en parte por #405 (abajo). Detalle en
  `docs/informe-evaluacion-ia-b2.md`.
- **Cierre de brechas de la evaluación (2026-12-14, #405):** el turno usa el verificador del
  nivel (un reintento de estilo). Batería (Sonnet/Opus, 3 corridas): A1 24/27, A2 30/30,
  B1 30/30, B2 30/30, C1 29/30 (primera medición de C1). Gemma local, una corrida del banco en
  dev: verificador 48/48, 48/48, 54/54, 54/54 y 48/48; registro A1 35/48 → **42/48**, A2 46/48.
  Respuestas en Gemini (A2): verificador 42/42, registro 38/42. El reintento de estilo se usó 3 veces en
  210 turnos. Sin verificar: velocidad en producción, DeepSeek y OpenRouter.
- **Banco del release 0.14.0 (2026-12-15, producción, Gemma local, store aislado, `main` en
  `46f0e1b`):** A2 8 conversaciones y B2 9 (85 turnos): 0 recuperaciones, re-preguntas 0 % y
  2 %, preguntas contestadas 13/13 y 16/16, escena lista p95 5,2 y 5,0 s. **Velocidad fuera de
  meta:** respuesta completa p50/p95 4,5/7,6 s (A2) y 4,6/6,9 s (B2), medida con la máquina
  cargada (carga 15–34). El banco completo de 20 conversaciones ya no corre con un solo
  perfil: ningún nivel abre las cinco escenas (con el perfil real, `code_review` abrió 0 turnos).
- **Reconocimiento de voz con acento (2026-12-19, rama `fix/stt-acento`):** banco sintético
  (voces es-MX/es-ES de macOS leyendo 10 frases en inglés, pasadas por Opus 32 kbps), % de
  palabras mal Paulina/Mónica: antes (base multilingüe q8) 23/42; ahora con WebGPU (small.en,
  encoder fp16) 14/22 a ~0,75 s por nota en Chrome; respaldo sin GPU (base.en q8, WASM) 10/33.
  small.en en WASM se descartó: ~10 s por nota (WASM de un hilo). Palabras sueltas: ningún
  modelo mejora (hasta la voz nativa falla 6–11 de 30). **Sin verificar:** con voz humana real
  y dentro de Electron con Gemma cargada a la vez en la GPU.
- **Repaso con audio, hallazgos de la evaluación (2026-12-15, #281):** arreglados 17 de los 20
  hallazgos de la evaluación del 2026-11-16 (1–7, 9–14, 16, 17, 19, 20; el 18 en parte), con pruebas.
  **Sin verificar en la app real:** sólo pruebas automáticas y smoke de producción; no se
  repitió el recorrido en vivo de la evaluación. Decidido: el borrado es por conversación, que
  equivale a un intento de una escena (8). Pendiente: reportar el fallo de micrófono al bus de
  fallos en vivo, foco entre pasos y región de anuncios por sonda (18), y poner en la spec los
  umbrales recalibrados (15).
- **Recuperaciones del agente de escena (2026-12-14, #406):** eran 14 de 210 turnos del banco
  (A1 1, A2 3, B1 1, B2 5, C1 4). La traza ahora nombra qué rechazó cada respuesta: todos los
  rechazos eran el veto de re-pregunta sobre respuestas correctas. Con el veto acotado y el
  rescate de la afirmación, una corrida del banco por nivel (Gemma local, dev): **0 de 210**;
  reintentos del validador 24 → 15; 6 turnos quedaron sólo con la afirmación, sin pregunta.
  1 turno de B1 sin respuesta por tiempo (máquina cargada; los tiempos de esta corrida no son
  comparables). La batería promptfoo no ejerce el agente de escena, sólo el turno aislado.
- **Actualización desde la app en macOS, de punta a punta (2026-12-14):** un build empaquetado
  como 0.13.5 (sin firmar, perfil aislado, fuera de `/Applications`) detectó la 0.13.6 publicada,
  bajó el `.dmg` (685 MB) a Descargas con progreso, verificó el sha512 contra `latest-mac.yml`,
  recambió su bundle, se relanzó como 0.13.6 y borró el `.dmg`. Sin verificar: el recambio con la
  app instalada en `/Applications`, y descargar/instalar en Windows y Linux empaquetados.
- **DeepSeek y OpenRouter (#393):** peticiones y validación con pruebas; sin probar con una
  llave real. Endpoints de verificación de llave responden 401 sin llave (comprobado).
- **Último release publicado:** v0.13.6 (2026-12-07, Latest): la persona habla a nivel A2 (#390;
  batería promptfoo A2 6/10 → 10/10; 65/65 respuestas de Gemma local cumplen el verificador A2).
  **v0.13.5 (2026-11-26):** el aviso de versión nueva abre Ajustes → System (#388).
- **v0.13.2 (2026-11-26, publicada):** primer release con el feed de
  electron-updater (#378; hasta v0.13.1 nunca se publicó), instalador de Windows sin espacios
  (#382) y escena de otro nivel con aviso (#376). Prueba de punta a punta con la 0.13.1
  instalada: el chequeo de arranque detecta la 0.13.2, pero los canales `updates-*` nunca se
  habían registrado (#383).
- **Auto-update de punta a punta (0.13.3 instalada contra la 0.13.4 publicada):** detecta la
  versión nueva, `updatesCurrentVersion`/`updatesLastStatus`/`updatesCheck` responden y el aviso
  «EMMA 0.13.4 is available» aparece en la barra lateral; el aviso abría Ajustes en la primera
  pestaña en vez de System (corregido en 0.13.5, #388). Descargar/instalar en Windows y Linux
  sin verificar empaquetado.
- **Velocidad con IA local (#386, A-B-B-A, 80 turnos por variante, producción):** el juez del
  turno corre después de responder: mediana 4,8 → 3,9 s, p95 8,6 → 6,8 s, turnos ≤ 4 s
  31 → 55 %; re-preguntas 3 → 4 de 80, 100 % preguntas contestadas en ambas. Meta de 4 s
  cumplida en la mediana, no en el p95.
- **v0.13.1 (borrador):** respaldo local en carrera para el turno en la nube (#373).
- **v0.13.0 (2026-11-26, publicada, 3 instaladores; build verde
  en las tres plataformas al primer intento): tiempo verbal verificado en «Teach me» (#355),
  práctica de pronunciación y chat flotante con EMMA (#357), unidades sólo del nivel del
  aprendiz, respuestas de la conversación en la nube opcionales (#348; Gemini
  flash-lite-latest por defecto: 2.5-flash-lite y 2.5-pro fueron retirados) y fuentes en el
  repo (#368: el build ya no descarga de Google). Banco contra el build de producción
  (`--prod`): escena lista ≤ 5 s, 0 recuperaciones, 2 % re-preguntas, 100 % preguntas
  contestadas; respuesta completa con IA local 4,9 s p50 / 7,4 s p95 (meta 4 s, no
  alcanzada; con la nube p50 2,1 s). Notas en `docs/releases/0.13.0.md`.
- **v0.12.0 (2026-11-25, publicada):** (2026-11-25, marcada Latest, 3 instaladores): simulación
  productiva (#323). Turno de ≤ 2 llamadas al LLM (sin juez LLM, gramática después de responder),
  respuesta visible en streaming, contesta las preguntas del aprendiz, escena precalculada desde el
  mapa y reanudación con el mismo caso. Banco de 20 conversaciones (`pnpm eval:simulacion`): 0
  recuperaciones, 5 % re-preguntas, 100 % preguntas contestadas; latencia local p50 5,0 s / p95
  8,5 s y escena lista p95 18 s (metas no alcanzadas, declaradas en `docs/releases/0.12.0.md`). El
  build de macOS y Linux falló una vez en `next/font` (descarga de Google Fonts) y pasó al relanzar.
- **v0.11.0 (2026-11-24, publicada):** 3 instaladores, build verde en las tres plataformas: repaso con audio (Text/Audio/Mixed), chequeo de setup antes del
  onboarding y gestión del audio guardado (#320). CI sin la descarga CUDA de onnxruntime-node
  (#321: el asset de GitHub daba 404). Notas en `docs/releases/0.11.0.md`.
- **v0.10.0 (2026-10-24, publicada):** nube desde la puerta de IA
  para equipos modestos (#261), voz nativa con onnxruntime-node en un utilityProcess (#269:
  0,68 s contra 9,6 s en WASM; verificada en la app empaquetada en Windows y macOS) y gate
  verde en Windows (#260). Notas en `docs/releases/0.10.0.md`.
- **v0.9.2 (2026-10-13, publicada):** IA 100 % local. El motor
  de Gemma (`@litert-lm/core`) y su WASM se sirven desde `app://-/litert/` (copiados en el
  build; #248): Gemma generó una escena en 20 s con 0 requests a jsdelivr (verificado por CDP).
  Resaltado de la escena con nombres con punto y sin el punto final de las horas (#256).
  (La deuda de Kokoro en WASM de un hilo la resolvió la voz nativa de v0.10.0.)
- **v0.9.1 (2026-10-13, publicada):** voz
  100 % local. Kokoro corre en un Web Worker con WASM fp32 (#245): en WebGPU competía con
  Gemma (2–16 s y un cierre inesperado). Síntesis por oración; main registra
  `render-process-gone` / `child-process-gone`. Verificado en la app real con el perfil del
  usuario y Gemma cargada: Kokoro en 10/10 reproducciones sin cierres, primer sonido
  0,5–8,4 s (mediana ~3 s), 0,25 s con caché. Muestra de voz por protopersona (#246).
  Edge-TTS retirado (#247; 403 de Microsoft desde ~2026-10-10): la cadena es Kokoro ⇒ Web
  Speech y el runtime WASM de onnxruntime va empaquetado en `app://-/ort/` (0 requests a
  jsdelivr verificado por CDP). Instaladores de Windows y Linux sin probar a mano; Whisper
  con el WASM empaquetado sin ejercitar en vivo (requiere micrófono).
- **v0.9.0 (2026-10-12, publicada):** cierre guiado y niveles propios (#206, PR #214), Teach
  me en columna lateral, frases clave en la franja SCENE (#228), «Level up!» interactivo y
  menús nativos en inglés (#239), juez de escena (#229) y voz local Kokoro (#230). Antes:
  v0.8.1 (gamificación #216), v0.8.0, v0.7.0 y v0.6.0. v0.1.0 quedó retirada de hecho (dmg
  roto, gotcha 2026-08-31) y v0.1.1 sigue en BORRADOR. Publicar un borrador sigue siendo
  gesto del humano.
- **Arquitectura viva en PFA (2026-10-10, #203 y #213):** cuatro proyectos de la app —
  «EMMA · Arquitectura», «EMMA · Conversación», «EMMA · Progreso y práctica» y «EMMA ·
  Onboarding»— con las cinco vistas BPMN regeneradas desde `docs/diagramas/` (juez de
  coherencia, onda en vivo, pares en oraciones, bloqueo por lecciones pendientes, cierre
  guiado, niveles y XP). Diagramas de trabajo en la org `proyecto-integrador` del MCP.
  Los proyectos viejos «Flujos y procesos» y «Arquitectura» quedan en la app hasta que el
  humano los borre.
  Pendiente: llevar al lienzo lo del 2026-10-12 —juez de escena en «Turno de chat» y el
  carril «Voz de Emma» (Kokoro local) en «Voz y pronunciación»—; las instantáneas de
  `docs/diagramas/` ya lo tienen (app no conectada).
- **Milestone v0.5.0 fusionado (2026-09-25):** lección en karaoke con audio al lado, escena
  visible en modal durante el chat, correcciones triviales fuera del feedback, gramática con
  tres formas y verbos resaltados, lista de lecciones («Mis lecciones» en Práctica), turnos
  con voz obligatoria y corrector ortográfico en inglés en todas las plataformas (issues
  #167–#174, #182; PRs #175–#179, #181, #185). Más **v0.6.0**: prácticas dinámicas (#183,
  PR #184).
- **Vitrina pública** (capturas y textos al día con v0.9.1 — Level 1–5, frases clave, voz local —, PR #254, con datos de ejemplo ficticios;
  describe la versión descargable, no `main` — se recaptura con el próximo release):
  https://raalzate.github.io/emma-desktop/ — sitio estático en
  `site/`, publicado en la rama `gh-pages` por `.github/workflows/pages.yml`. Los
  botones de descarga apuntan a la última release publicada (la API de GitHub los
  reescribe con el instalador de cada plataforma; sin red cae a `/releases/latest`).

## Señales

| Señal | Comando | Resultado |
|---|---|---|
| Self-test del arnés | `node scripts/harness-selftest.mjs` | verde — cada regla del config probada con una muestra que el freno bloquea |
| Link-check de docs | `node scripts/docs-linkcheck.mjs` | verde — enlaces, rutas citadas, scripts npm/pnpm citados y honestidad BLOCKING de la constitución |
| Lint de convenciones | `node scripts/repo-lint.mjs` | verde — PUREZA (domain/application/infrastructure), ANY, SECRETO, CONSOLE, ONLY, INCIDENTE |
| Artefactos en su lugar | `node scripts/artifacts-check.mjs` | verde — artefactos SDD en issues de GitHub; sin `specs/` en el repo |
| Diagramas sincronizados | `node scripts/diagrams-check.mjs` | verde — 5 vistas BPMN, 147 elementos; cajas en lenguaje de producto y anclas que apuntan a código que existe |
| Typecheck | `pnpm typecheck` | verde (tsconfig app + electron) |
| Tests | `pnpm test` | verde — 2090 pruebas en 259 archivos |
| Build de producción | `pnpm build` | verde — next export + tsc electron + move-out |
| Smoke de producción | `pnpm smoke` | verde — Electron carga `app://-` con contenido (camino empaquetado); OMITIDA donde no hay binario de Electron (gate de CI) |

Pre-commit instalado: sí (`core.hooksPath=.githooks`). CI corre el mismo gate: workflow
`.github/workflows/ci.yml` (`pnpm gate`) en cada push/PR a `main`. Push directo a `main`
bloqueado dos veces: `.githooks/pre-push` (local, antes de la red) y la protección de rama
en GitHub (server-side, exige PR con el check `gate` verde). La ruta SDD vive en
issues con `scripts/sdd-github.mjs` (`pnpm sdd:new · sdd:tasks · sdd:status · sdd:mirror`);
el directorio `specs/` se eliminó el 2026-09-01 — los 14 specs y 70 tareas ya estaban
espejados en issues (`sdd:feature` / `sdd:task`) y ahora las issues son el único registro.
Releases: tag `v*` dispara
`.github/workflows/release-build.yml` (dmg · exe · AppImage, borrador de release);
el proceso está escrito en `docs/RELEASE.md`, las notas viven en `docs/releases/`
(regla RELEASE del lint: sin notas de la versión no hay gate verde) y el primer
release real (v0.1.0) se publicó el 2026-08-31.

El gate se probó ROJO a propósito (2026-08-26): un `: any` temporal en `src/domain/` hizo
fallar `repo-lint` con la regla ANY. Un gate que nunca falló es una esperanza, no un gate.

**Madurez del arnés (escala L0–L4 de `docs/buenas-practicas.md`): L3, camino a L4** — gate
único con pre-commit y hooks del ciclo del agente vivos (self-test verde), rutas protegidas,
subagentes y comandos instalados, CI corriendo el mismo gate y `main` protegida (2026-08-31).
El ciclo RHO se estrenó el 2026-08-31: `/harness-audit` encontró punteros muertos y un
artículo BLOCKING sin freno, y `/lesson` los convirtió en dos frenos nuevos del link-check
con sus casos de self-test (primer gotcha real en `docs/gotchas.md`). L4 pide que el ciclo
sea rutina, no estreno.

## Deuda conocida

- **Voz nativa (#269, rama `feat/v0.10-nube-y-voz`, 2026-10-23):** Kokoro con onnxruntime-node en
  un utilityProcess. Verificado en macOS arm64 (app dev por CDP: 0,68 s para una frase que
  en WASM tardaba 9,6 s; primer sonido del onboarding a 1,7 s) y `pnpm voice:smoke` verde
  (RTF 0,28). Carga desde asar con `utilityProcess` probada con un asar mínimo. **Sin
  verificar todavía:** un instalador probado a mano en un equipo del cliente. El job
  `packaged` del workflow `voice-smoke` arma la app real (`--dir`, sin publicar) en Windows
  y macOS y exige que hable con el motor nativo desde el asar. Windows: `voice-smoke` verde en `windows-latest` (win32/x64, RTF 0,27 con la sesión
  caliente; 0,73 en la primera inferencia); falta probarlo en un equipo Windows del cliente.
- **Nube en la puerta de IA (#261, rama `feat/v0.10-nube-y-voz`, gate verde 2026-10-23):** sin
  probar en vivo con una llave real de Gemini ni en un equipo sin WebGPU; la verificación de
  llave (listado de modelos) y el reintento 429/5xx sólo están cubiertos por pruebas unitarias.
  El modo remoto sigue sin streaming.

- **Cobertura sin umbral:** `vitest.config.ts` no exige mínimo de cobertura; el Artículo 1
  (TDD) es REVIEW hasta que se declare `coverage.thresholds` (mecanismo candidato:
  `pnpm test:coverage` como señal del gate con umbral).
- **Smoke de producción no corre en el gate de CI:** `ci.yml` instala con
  `ELECTRON_SKIP_BINARY_DOWNLOAD=1`, así que la señal se OMITE ahí (omitido ≠ pasó);
  cubre el gate local y el workflow de release (3 plataformas). Aceptado a propósito
  (~100 MB por run); revisar si vuelve a doler.
- **Artículos REVIEW de la constitución** (1, 4, 6, 7, 9, 13): sin comando que falle; los
  juzga `reviewer`/`code-reviewer` en cada diff.
- **Artículo 10 reclasificado a REVIEW** (v1.3.0): "integridad de aserciones" no es verificable
  por máquina; lo juzga la revisión del diff. Volvería a BLOCKING sólo con un freno real.
