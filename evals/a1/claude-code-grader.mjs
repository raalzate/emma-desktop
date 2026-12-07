/**
 * Juez de promptfoo (`--grader file://...`) sobre Claude Code: evalúa las
 * rúbricas `llm-rubric` con la sesión del usuario, sin API key.
 * Modelo: EMMA_EVAL_GRADER_MODEL (def. opus; el juez debe ser más grande que
 * el modelo evaluado).
 */

import { claudeCode } from "./claude-code.mjs";

export default class ClaudeCodeGrader {
  id() {
    return `claude-code:${process.env.EMMA_EVAL_GRADER_MODEL ?? "opus"}`;
  }

  async callApi(prompt) {
    try {
      const output = await claudeCode({ model: process.env.EMMA_EVAL_GRADER_MODEL ?? "opus", prompt });
      return { output };
    } catch (err) {
      return { error: String(err?.message ?? err) };
    }
  }
}
