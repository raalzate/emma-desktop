/**
 * Aserción determinista de promptfoo: la respuesta pasa `checkC1Reply`
 * (dominio, con prueba en src/domain/cefr/__tests__/c1-reply-check.test.ts).
 * El bundle es el de `evals/a1/` (`pnpm eval:a1:build`), compartido por las suites.
 */

import { checkC1Reply } from "../a1/.build/emma-lib.mjs";

export default function c1Style(output) {
  const { ok, violations, metrics } = checkC1Reply(output);
  return {
    pass: ok,
    score: ok ? 1 : 0,
    reason: ok
      ? `C1 ok (${metrics.sentences} oraciones, máx. ${metrics.maxWordsPerSentence} palabras, ${metrics.questions} preguntas)`
      : `Viola C1: ${violations.join(", ")} — ${JSON.stringify(metrics)}`,
  };
}
