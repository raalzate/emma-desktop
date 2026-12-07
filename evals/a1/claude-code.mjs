/**
 * Llamada de un solo turno a Claude Code (`claude -p`) con la sesión ya
 * iniciada del usuario: sin API key. La usan el provider de la escena
 * (EMMA_EVAL_BASE_URL=claude-code) y el juez (`claude-code-grader.mjs`).
 *
 * Aislamiento: sin herramientas, sin MCP, sin settings/hooks, sin CLAUDE.md ni
 * memoria, cwd en el tmp del sistema y sin guardar la sesión. Lo único que
 * Claude Code sigue inyectando es la identidad de la cuenta (email).
 * `--bare` lo evitaría pero no lee el keychain y no autentica.
 */

import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

const TIMEOUT_MS = 180_000;

/** Corre `claude -p` con `prompt` por stdin y devuelve el texto de la respuesta. */
export function claudeCode({ model, system, prompt }) {
  const args = [
    "-p",
    "--model", model,
    "--tools", "",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--no-session-persistence",
    "--output-format", "text",
    ...(system ? ["--system-prompt", system] : []),
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.EMMA_EVAL_CLAUDE_BIN ?? "claude", args, {
      cwd: tmpdir(),
      env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve(out.trim());
      reject(new Error(`claude -p salió con ${code}: ${(err || out).slice(0, 300)}`));
    });
    child.stdin.end(prompt);
  });
}
