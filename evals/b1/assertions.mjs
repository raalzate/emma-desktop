/**
 * Aserción determinista de promptfoo: la respuesta pasa `checkB1Reply`
 * (dominio, con prueba en src/domain/cefr/__tests__/b1-reply-check.test.ts).
 * El bundle es el de `evals/a1/` (`pnpm eval:a1:build`), compartido por las suites.
 */

import { checkB1Reply } from "../a1/.build/emma-lib.mjs";

export default function b1Style(output) {
  const { ok, violations, metrics } = checkB1Reply(output);
  return {
    pass: ok,
    score: ok ? 1 : 0,
    reason: ok
      ? `B1 ok (${metrics.sentences} oraciones, máx. ${metrics.maxWordsPerSentence} palabras, ${metrics.questions} preguntas)`
      : `Viola B1: ${violations.join(", ")} — ${JSON.stringify(metrics)}`,
  };
}
