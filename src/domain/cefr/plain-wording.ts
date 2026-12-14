/**
 * Redacción llana para los niveles iniciales (#402).
 *
 * El "why": el modelo local respeta el largo que pide `LEVEL_STYLE`, pero
 * repite coloquialismos cortos («got it», «hot topic», «have a good one»)
 * aunque el prompt los prohíba y los nombre: medido con el banco de simulación,
 * el registro A1 quedó igual antes y después de cambiar el prompt. Un reemplazo
 * determinista no depende de que el modelo obedezca ni agrega una llamada.
 *
 * Sólo A1 y A2: desde B1 esos coloquialismos son parte del registro. Dominio puro.
 */

type Rule = readonly [pattern: RegExp, plain: string];

/** Coloquialismos que ni A1 ni A2 leen literal. */
const BASIC_RULES: readonly Rule[] = [
  [/\bhave a good one\b/gi, "have a good day"],
  [/\bhot topic\b/gi, "popular topic"],
  [/\btricky\b/gi, "hard"],
  [/\bgot it\b/gi, "okay"],
  [/\bwhat(?:'s| is) on your mind\b/gi, "what do you want to talk about"],
  [/\bi hear you\b/gi, "I understand"],
  [/\bsee you around\b/gi, "see you later"],
  [/\bbig move\b/gi, "big change"],
  [/\bcool stuff\b/gi, "good things"],
  [/\btake away from\b/gi, "learn from"],
  // Palabra B2 que la batería de A2 repite en «pedir ayuda» con modelos grandes.
  [/\bfrustrating\b/gi, "hard"],
];

/** Sólo A1: presente perfecto y vocabulario que A2 ya maneja. */
const A1_RULES: readonly Rule[] = [
  [/\bwhat have you tried so far\b/gi, "what did you try"],
  [/\bspecific /gi, ""],
  [/\btough\b/gi, "hard"],
  [/\blet me know\b/gi, "tell me"],
  [/\bfind out\b/gi, "find"],
  // #405: redacción del modelo local que el juez reprobó en A1.
  [/\bwhich talk brought you here\b/gi, "which talk do you want to see"],
  [/\bis (?:huge|a big thing)\b/gi, "is very popular"],
  [/\bpoints to\b/gi, "can be"],
  [/\blook forward to seeing\b/gi, "want to see"],
  [/\blet'?s keep this quick\b/gi, "this is a short meeting"],
  [/\bit sounds like\b/gi, "I think"],
  [/\bserious stuff\b/gi, "important things"],
];

const RULES_BY_LEVEL: Readonly<Record<string, readonly Rule[]>> = {
  A1: [...BASIC_RULES, ...A1_RULES],
  A2: BASIC_RULES,
};

/** Copia la mayúscula inicial de lo reemplazado («Got it» → «Okay»). */
function matchCase(original: string, plain: string): string {
  if (!plain) return plain;
  const startsUpper = /^\p{Lu}/u.test(original);
  // «I understand» ya trae su mayúscula propia: no se baja.
  if (!startsUpper) return plain;
  return plain[0].toUpperCase() + plain.slice(1);
}

/** Reemplaza los coloquialismos por su forma llana según el nivel del aprendiz. */
export function plainWordingFor(level: string, reply: string): string {
  const rules = RULES_BY_LEVEL[level];
  if (!rules) return reply;
  return rules.reduce(
    (text, [pattern, plain]) => text.replace(pattern, (match) => matchCase(match, plain)),
    reply,
  );
}
