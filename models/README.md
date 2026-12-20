# Modelos verificados con TLA-ts

[TLA-ts](https://tla-ts.com) transpila TypeScript a TLA+ y lo verifica por
exploración exhaustiva de estados (model checking). Cada `*.tla.ts` de esta
carpeta modela un flujo de EMMA importando las reglas puras del dominio, sin
copiarlas.

```bash
pnpm models:check     # todos los modelos; sale ≠ 0 si una propiedad se rompe
```

Versión fijada en `package.json` (`tla` 0.0.22): la herramienta es 0.0.x y
cambia seguido. Todavía **no** es señal del gate (los 7 modelos juntos tardan
más de 15 min en un hilo). Los 13 defectos que encontraron están corregidos y
todos los modelos salen con código 0; resultados completos en
[`docs/informe-verificacion-formal-tla.md`](../docs/informe-verificacion-formal-tla.md).

| Modelo | Flujo | Estado |
|---|---|---|
| `agentic-onboarding.tla.ts` | Onboarding conversacional | Cumple |
| `practice-path.tla.ts` | Sesión de ejercicios | Cumple (corregido) |
| `gamification.tla.ts` | XP, racha y logros | Cumple (corregido) |
| `app-update.tla.ts` | Actualización desde la app | Cumple (corregido) |
| `level-progression.tla.ts` | Progresión de nivel | Cumple (corregido) |
| `srs-review.tla.ts` | Repaso SRS | Cumple (corregido) |
| `chat-turn.tla.ts` | Turno de chat y cierre de escena | Cumple (corregido) |

## `agentic-onboarding.tla.ts`

Modela `runAgenticOnboarding`, el onboarding que corre la app. Cada turno del
bucle es una acción; el verificador prueba toda combinación de lo que el LLM
extrae (dato, ruido de una letra o nada) y de si el rescate estricto lo
encuentra, partiendo de cualquier perfil a medio llenar.

| Propiedad | Tipo | Qué asegura |
|---|---|---|
| `completedOnlyWhenFull` | invariante | Solo se marca completado con los cuatro campos obligatorios |
| `attemptsWithinCap` | invariante | Ningún campo se pregunta más de 2 veces |
| `turnCapNeverBinds` | invariante | El tope de 12 turnos nunca es el que corta |
| `pauseMeansGivenUp` | invariante | Terminar sin completar implica un campo abandonado |
| `givenUpIsNeverAskedAgain` | paso (`@always`) | Un campo abandonado no se vuelve a preguntar |
| `capturedStaysCaptured` | paso (`@always`) | Un dato capturado no se pierde después |
| `alwaysEnds` | vivacidad (`@eventually`) | El onboarding siempre termina |

Resultado (2026-12-19): 1 127 estados distintos, profundidad 10, sin errores,
unos 3 min.

**Supuestos y límites:** `@fair` en `playTurn` supone que el aprendiz siempre
termina respondiendo. Fuera del modelo: el texto de los mensajes, el timeout
(equivale a un turno sin extracción), `yearsInRole` (no es obligatorio) y la
persistencia. Los valores de cada campo son un dato representativo, no texto
arbitrario.

**Hallazgos:**
- Hay como mucho 8 turnos (4 campos × 2 intentos), así que el tope de 12 nunca
  actúa. Con 3 intentos por campo sí actúa: corta en el turno 12 sin agotar
  los campos (lo muestra el verificador). Si se sube el tope de intentos, hay
  que subir también el de turnos.
- Un campo abandonado puede capturarse más tarde si el aprendiz lo menciona
  contestando otra pregunta; el onboarding entonces se completa. Es deseado.
