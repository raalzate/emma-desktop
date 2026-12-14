/**
 * Aserción determinista de promptfoo: la respuesta pasa `checkB2Reply`
 * (dominio, con prueba en src/domain/cefr/__tests__/b2-reply-check.test.ts).
 * El bundle es el de `evals/a1/` (`pnpm eval:a1:build`), compartido por las suites.
 */

import { checkB2Reply } from "../a1/.build/emma-lib.mjs";

export default function b2Style(output) {
  const { ok, violations, metrics } = checkB2Reply(output);
  return {
    pass: ok,
    score: ok ? 1 : 0,
    reason: ok
      ? `B2 ok (${metrics.sentences} oraciones, máx. ${metrics.maxWordsPerSentence} palabras, ${metrics.questions} preguntas)`
      : `Viola B2: ${violations.join(", ")} — ${JSON.stringify(metrics)}`,
  };
}
