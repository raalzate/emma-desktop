"use client";

/**
 * Cierra la sesión: arma la métrica, pide el reporte en markdown, evalúa la
 * progresión (promoción de nivel) y, si el escenario se superó, lo marca como
 * pasado. Devuelve el reporte + un veredicto legible con el próximo escenario.
 */

import { runClosing } from "@/components/chat/closing-run";
import { useState } from "react";
import type { EmmaRuntime } from "@/interface/emma-runtime";
import { levelLabel, type CefrLevel } from "@/domain/cefr/cefr-ladder";
import type { Scenario } from "@/domain/scenarios/scenario";
import type { SituationVariant } from "@/domain/situations/situation-variant";
import type { ChatTurn, SilentError } from "@/domain/chat/simulation-session";
import { isPass } from "@/domain/progression/promotion-policy";
import type { PracticeRecommendation } from "@/domain/tutor/practice-recommender";
import { sessionActivities, type XpLine } from "@/domain/gamification/xp-rules";
import { awardActivities } from "@/components/gamification/award-activity";
import { buildSceneNarration } from "@/domain/chat/scene-narration";
import { personaFor } from "@/domain/personas/protopersona";
import { phrasesToKeep, type PhraseToKeep } from "@/domain/audio/scene-phrases";

interface Args {
  runtime: EmmaRuntime;
  scenario: Scenario;
  situation: SituationVariant | null;
  level: CefrLevel;
  turns: number;
  errors: SilentError[];
  /** Turnos de la escena: de sus tiempos y longitudes salen las métricas del método. */
  messages: ChatTurn[];
  /** Turno → clip de voz del aprendiz: el error de ese turno lleva su audio al repaso. */
  clipOfTurn?: Record<number, string>;
  /** Resuelve cuando los clips en guardado ya están en `clipOfTurn` (el cierre los espera). */
  clipsSettled?: () => Promise<void>;
  /** Narrativa del contrato de escena (la misma franja SCENE que vio el aprendiz). */
  narrative?: string | null;
  /**
   * Todos los errores de la sesión, esperando la gramática aún en cola. Sin
   * esto, la lección usaba los del render y omitía los del último turno.
   */
  errorsSettled?: () => Promise<SilentError[]>;
  /** El cierre empezó: la sesión deja de aceptar turnos. */
  onStart?: () => void;
  /** La lección no se pudo generar: el cierre se deshace. */
  onAbort?: () => void;
}

export interface FinishOutcome {
  report: string;
  verdict: string;
  /** Lección de Emma en inglés hablado (para audio y ayuda en español). */
  lesson: string | null;
  /** Siguiente escenario recomendado en la ruta, si hay uno pendiente. */
  next: { scenarioType: string; title: string } | null;
  /** Decisión metodológica de Emma: avanzar de nivel, pasar o repetir. */
  decision: { promoted: boolean; newLevel: string; passed: boolean };
  /** Próximos pasos sugeridos por EMMA (ejercicio, SRS, par mínimo, escenario). */
  recommendations: PracticeRecommendation[];
  /** Correcciones reportables: sin ellas el cierre pregunta en vez de asignar (#211). */
  correctionsCount: number;
  /** XP ganado en la sesión (#216, H6); null si no se pudo otorgar. */
  xp: { total: number; lines: XpLine[] } | null;
  /** Frases de EMMA a guardar como audio al cerrar el diálogo (FR-003). */
  phrases: PhraseToKeep[];
}

/** Frases clave de la franja SCENE + correcciones del cierre (misma definición que la UI). */
export function phrasesOfSession(a: {
  scenario: Scenario;
  situation: SituationVariant | null;
  errors: SilentError[];
  narrative?: string | null;
}): PhraseToKeep[] {
  const persona = personaFor(a.scenario.scenarioType, a.scenario.emmaRole);
  const narration = buildSceneNarration({
    scenarioTitle: a.scenario.title,
    scenarioDescription: a.scenario.description,
    situation: a.situation,
    personaName: persona.name,
    personaRole: persona.role,
    narrative: a.narrative,
  });
  return phrasesToKeep({ narration, personaName: persona.name, corrections: a.errors });
}

// Traduce el resultado de progresión a un mensaje breve para el toast.
function verdictOf(promoted: boolean, newLevel: string, passed: boolean, next?: string): string {
  const tail = next ? ` Suggestion: ${next}.` : "";
  if (promoted) return `You moved up to ${levelLabel(newLevel) || newLevel}!${tail}`;
  if (passed) return `Scenario passed!${tail}`;
  return `Keep practicing.${tail}`;
}

export function useFinishSession(a: Args) {
  const [outcome, setOutcome] = useState<FinishOutcome | null>(null);
  const [running, setRunning] = useState(false);

  const finish = () =>
    runClosing({
      onStart: () => {
        a.onStart?.();
        setRunning(true);
      },
      onAbort: () => a.onAbort?.(),
      onDone: () => setRunning(false),
      work: () => generate(),
    });

  const generate = async () => {
    const errors = a.errorsSettled ? await a.errorsSettled() : a.errors;
    const metric = { turns: a.turns, errors: errors.length };
    await a.clipsSettled?.();
    const { report, lesson, recommendations, correctionsCount } = await a.runtime.finishSession({
      scenario: a.scenario, metric, errors, level: a.level,
      situation: a.situation, situationTitle: a.situation?.title,
      messages: a.messages, clipOfTurn: a.clipOfTurn,
    });
    const passed = isPass(metric, a.level);
    const prog = await a.runtime.evaluateProgression(a.level, metric);
    if (passed || prog.promoted) await a.runtime.markPassed(a.level, a.scenario.scenarioType);
    const next = await a.runtime.recommendNext(a.level);
    const award = await awardActivities(
      sessionActivities({ turns: a.turns, errors: errors.length, passed, promoted: prog.promoted }),
    );
    setOutcome({
      report,
      verdict: verdictOf(prog.promoted, prog.newLevel, passed, next?.title),
      lesson,
      next: next ? { scenarioType: next.scenarioType, title: next.title } : null,
      decision: { promoted: prog.promoted, newLevel: prog.newLevel, passed },
      recommendations,
      correctionsCount,
      xp: award ? { total: award.xp, lines: award.lines } : null,
      phrases: phrasesOfSession({ ...a, errors }),
    });
  };

  return { outcome, running, finish, reset: () => setOutcome(null) };
}
