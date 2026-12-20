/** Evalúa la métrica de sesión, actualiza la racha y promueve CEFR al alcanzar el umbral. */

import { isCefrLevel, nextLevel } from "@/domain/cefr/cefr-ladder";
import type { IProfileLevelRepository } from "@/domain/profile/i-profile-level-repository";
import type { IProgressionRepository } from "@/domain/progression/i-progression-repository";
import { pendingPromotionFrom, type ProgressionState } from "@/domain/progression/progression-state";
import { isPass, isPromotionReady } from "@/domain/progression/promotion-policy";
import type { SessionMetric } from "@/domain/progression/session-metric";

/** Resultado de una pasada de evaluación. */
export interface ProgressionResult {
  promoted: boolean;
  oldLevel: string;
  newLevel: string;
  streak: number;
}

function nextState(
  userId: number,
  currentLevel: string,
  priorStreak: number,
  passed: boolean,
): [ProgressionState, boolean] {
  const streak = passed ? priorStreak + 1 : 0;
  const promotedLevel = isPromotionReady(streak) ? nextLevel(currentLevel) : null;
  const finalLevel = promotedLevel ?? currentLevel;
  const finalStreak = promotedLevel ? 0 : streak;
  const state: ProgressionState = { userId, level: finalLevel, streak: finalStreak };
  return [state, promotedLevel !== null];
}

/** Archivador del historial al superar un nivel (lo cumple ArchiveHistoryOnLevelUpUseCase). */
export interface LevelUpArchiver {
  execute(fromLevel: string): Promise<unknown>;
}

/** Puntúa una sesión, persiste racha/nivel nuevos y devuelve el resultado de promoción. */
export class EvaluateProgressionUseCase {
  constructor(
    private readonly repo: IProgressionRepository,
    private readonly profile: IProfileLevelRepository,
    private readonly archive: LevelUpArchiver,
    private readonly now: () => string,
  ) {}

  async execute(
    userId: number,
    currentLevel: string,
    metric: SessionMetric,
  ): Promise<ProgressionResult> {
    const prior = await this.repo.get(userId);
    const recovered = prior ? await this.finishPendingPromotion(prior) : null;
    const level = recovered?.level ?? currentLevel;
    const priorStreak = recovered ? recovered.streak : (prior?.streak ?? 0);
    const [state, promoted] = nextState(userId, level, priorStreak, isPass(metric, currentLevel));
    if (promoted) await this.promote(state, level);
    else await this.repo.upsert(state);
    return {
      promoted: promoted || recovered !== null,
      oldLevel: currentLevel,
      newLevel: state.level,
      streak: state.streak,
    };
  }

  /**
   * Promueve en orden seguro ante cortes: 1) intención + racha 0 en el repo,
   * 2) perfil, 3) archivado, 4) se borra la intención. Un corte entre pasos lo
   * repara `finishPromotion` en la sesión siguiente.
   */
  private async promote(state: ProgressionState, oldLevel: string): Promise<void> {
    await this.repo.upsert({ ...state, pendingFrom: oldLevel });
    await this.applyPromotion(oldLevel, state.level);
    await this.repo.upsert(state);
  }

  /** Al arrancar la app: completa una promoción a medias. True si había una. */
  async recover(userId: number): Promise<boolean> {
    const prior = await this.repo.get(userId);
    return prior !== null && (await this.finishPendingPromotion(prior)) !== null;
  }

  /** Completa una promoción que quedó a medias (escrituras idempotentes); null si no hay. */
  private async finishPendingPromotion(prior: ProgressionState): Promise<ProgressionState | null> {
    const from = pendingPromotionFrom(prior);
    if (from === null) return null;
    const done: ProgressionState = { userId: prior.userId, level: prior.level, streak: prior.streak };
    await this.applyPromotion(from, prior.level);
    await this.repo.upsert(done);
    return done;
  }

  /** El perfil es la fuente de verdad del nivel; el historial del nivel superado se archiva. */
  private async applyPromotion(oldLevel: string, newLevel: string): Promise<void> {
    if (isCefrLevel(newLevel)) await this.profile.setEnglishLevel(newLevel, this.now());
    await this.archive.execute(oldLevel);
  }
}
