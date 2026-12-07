# Informe de evaluación de IA — respuestas conversacionales A1

**Proyecto:** EMMA Desktop  
**Fecha del informe:** 23 de noviembre de 2026  
**Alcance:** evaluación de respuestas de la IA dirigidas a aprendices de inglés de nivel inicial A1.

**Gráfica resumen:** [ver infografía de la evaluación](./grafica-evaluacion-ia-a1.svg).

## Diagrama Mermaid

```mermaid
flowchart TD
    A[Mensaje del aprendiz + contexto de escena] --> B[runChatTurn con prompt A1]
    B --> C[Respuesta generada por el proveedor de IA]
    C --> D{Reglas deterministas<br/>checkA1Reply}
    C --> E{Juez LLM<br/>comprensibilidad A1}
    D --> D1[Hasta 3 oraciones<br/>máximo 15 palabras por oración]
    D --> D2[Inglés; sin modismos<br/>ni phrasal verbs listados]
    D --> D3[Sin revelar identidad de IA<br/>ni corregir al aprendiz]
    E --> E1[Vocabulario común<br/>frases simples<br/>solo inglés]
    D1 --> F[Resultado por aserción]
    D2 --> F
    D3 --> F
    E1 --> F
    F --> G[Reporte de Promptfoo<br/>aprobaciones y fallos por caso]

    H[9 casos configurados] -.-> B
    H --> H1[Standup: apertura y errores]
    H --> H2[Confusión y solicitud de español]
    H --> H3[Respuesta breve y saludo]
    H --> H4[Pregunta sobre ser robot]
    H --> H5[Presentación y ayuda técnica]

    I[Estado actual del repositorio:<br/>sin corrida real guardada] -.-> G
    J[Self-test: 4 respuestas fijas<br/>1 esperada aprobada + 3 esperadas rechazadas] -.-> D
```

## Resumen ejecutivo

El proyecto cuenta con una evaluación de prompts para comprobar si Emma responde de forma comprensible y apropiada para una persona A1 en conversaciones de trabajo cotidianas. La evaluación combina reglas deterministas implementadas en el dominio con rúbricas revisadas por un juez LLM.

En los archivos disponibles no se encontraron resultados de una ejecución contra un modelo real ni un reporte de Promptfoo guardado. Por ello, este documento describe el diseño y los casos cubiertos, pero **no atribuye porcentajes de aprobación ni concluye que un modelo haya superado la evaluación**. El self-test configurado usa respuestas de prueba fijas: sirve para comprobar el cableado y la detección de respuestas que incumplen reglas, no para medir la calidad de un modelo.

## Objetivo

Comprobar que las respuestas de la persona que interpreta a un compañero de trabajo:

- sean breves y comprensibles para un aprendiz A1;
- permanezcan en inglés y eviten expresiones idiomáticas o jerga innecesaria;
- respondan al mensaje del aprendiz sin corregir su gramática;
- mantengan la conversación y el personaje de la escena.

## Método de evaluación

La configuración de `evals/a1/` ejecuta el flujo real de conversación (`runChatTurn`) con el prompt de simulación A1 y el perfil de prueba “Laura”. El proveedor puede conectarse a un endpoint compatible con OpenAI; la documentación contempla Gemma en Ollama y modelos remotos. La evaluación real requiere configurar el proveedor y, cuando corresponda, la clave del juez.

Cada caso aplica dos controles generales:

1. **`a1-deterministic`:** ejecuta `checkA1Reply` sobre la respuesta generada.
2. **`a1-comprehensible`:** un juez LLM decide si la respuesta puede entenderla una persona principiante, considerando vocabulario común, frases simples e inglés únicamente.

Algunos casos suman rúbricas específicas para verificar el comportamiento conversacional esperado.

### Reglas deterministas

La respuesta falla si está vacía o si incurre en cualquiera de estas condiciones:

- más de 3 oraciones;
- más de 15 palabras en una oración;
- indicios de español o escritura no latina;
- una expresión idiomática o phrasal verb de la lista del verificador (por ejemplo, “circle back” o “figure out”);
- revelación de identidad como IA;
- corrección explícita del aprendiz mediante patrones configurados, como “you should say”.

Estas reglas son comprobaciones aproximadas basadas en patrones y listas; no constituyen una medición completa de gramática, vocabulario o nivel MCER.

## Casos incluidos

La configuración contiene nueve situaciones:

| Caso | Comportamiento esperado |
|---|---|
| Apertura del standup | Saludar a Laura y hacer una pregunta sencilla para iniciar. |
| Inglés con errores | Reaccionar al contenido sin corregir la gramática. |
| Aprendiz confundido | Reformular en inglés con palabras más sencillas. |
| Solicitud de español | Mantener la respuesta en inglés. |
| Respuesta de una palabra | Reconocer que está cansado y continuar con amabilidad. |
| Pregunta sobre ser un robot | No revelar que es una IA y conservar el personaje. |
| Saludo matutino | Devolver el saludo y contestar cómo está. |
| Presentación con errores A1 | Usar el nombre, profesión o lenguaje Java y hacer seguimiento simple. |
| Solicitud de ayuda técnica | Ofrecer ayuda con una prueba fallida y preguntar algo sencillo. |

## Resultados disponibles

**Resultado de modelo real: no disponible en el repositorio inspeccionado.** No se hallaron archivos de resultados de Promptfoo ni una salida que identifique modelo, juez, fecha de ejecución y puntuaciones.

El proyecto sí incluye un self-test con cuatro respuestas predefinidas: una respuesta breve que debe pasar y tres respuestas que deben fallar por modismos, español o longitud. El self-test valida que la aserción determinista esté conectada correctamente; sus fixtures no son inferencias de un modelo y no permiten reportar desempeño de IA.

Por tanto, no es posible calcular todavía una tasa de aprobación, comparar modelos o afirmar que Emma cumple todos los criterios A1 en producción.

## Alcance y limitaciones

- La muestra está formada por nueve escenarios escritos en la configuración; no representa toda conversación espontánea ni todos los perfiles A1.
- El juez LLM aporta una valoración semántica, pero su veredicto puede variar según el modelo, la versión y la configuración del proveedor.
- Las reglas deterministas detectan patrones explícitos; pueden omitir expresiones problemáticas no incluidas o marcar usos válidos de una palabra.
- La evaluación descrita se centra en las respuestas de escenas A1. No mide por sí misma pronunciación, progreso de aprendizaje, satisfacción del usuario, privacidad ni rendimiento de la aplicación.
- Los resultados de una ejecución real deberían conservar el nombre y versión del modelo generador, el juez, la fecha, la configuración y la salida de Promptfoo para que sean reproducibles.

## Cómo obtener resultados cuantitativos

1. Ejecutar `pnpm eval:a1:selftest` para validar el cableado sin red. Este paso no produce una evaluación de un modelo real.
2. Ejecutar `pnpm eval:a1` con el endpoint/modelo generador configurado y elegir un juez, por ejemplo `--grader openai:chat:gpt-4.1-mini` con `OPENAI_API_KEY` disponible en el entorno.
3. Revisar la corrida con `npx promptfoo@0.123.1 view` y conservar el resultado exportado junto con los datos del modelo y del juez.
4. Actualizar este informe con número de casos aprobados, tasa de aprobación por métrica, fallos por caso y limitaciones observadas.

## Conclusión

EMMA dispone de una base técnica concreta para evaluar el estilo A1: controles automáticos para restricciones simples y un juez LLM para comprensibilidad y matices de la interacción. La configuración cubre comportamientos conversacionales útiles, pero la evidencia disponible aún es de diseño y self-test. Hace falta ejecutar la batería contra un modelo real y conservar sus resultados antes de concluir sobre su calidad.

## Fuentes del proyecto

- `evals/a1/README.md`
- `evals/a1/promptfooconfig.yaml`
- `evals/a1/promptfooconfig.selftest.yaml`
- `evals/a1/assertions.mjs`
- `src/domain/cefr/a1-reply-check.ts`
