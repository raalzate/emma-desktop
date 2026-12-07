/**
 * Aserción determinista de promptfoo: la respuesta pasa `checkA2Reply`
 * (dominio, con prueba en src/domain/cefr/__tests__/a2-reply-check.test.ts).
 * El bundle es el de `evals/a1/` (`pnpm eval:a1:build`), compartido por ambas suites.
 */

import { checkA2Reply } from "../a1/.build/emma-lib.mjs";

export default function a2Style(output) {
  const { ok, violations, metrics } = checkA2Reply(output);
  return {
    pass: ok,
    score: ok ? 1 : 0,
    reason: ok
      ? `A2 ok (${metrics.sentences} oraciones, máx. ${metrics.maxWordsPerSentence} palabras)`
      : `Viola A2: ${violations.join(", ")} — ${JSON.stringify(metrics)}`,
  };
}
