/**
 * Libro de errores de la sesión: la gramática corre DESPUÉS de cada respuesta
 * (T9 de #323), así que al cerrar puede quedar un chequeo en cola. El cierre
 * espera al libro y lee TODOS los errores, no los del último render.
 *
 * El "why" (models/chat-turn.tla.ts): la lección usaba los errores del render y
 * dejaba fuera los del último turno; `isPass` cuenta errores por turno, así que
 * una sesión podía aprobar o promover con menos errores de los que tuvo.
 */

import { describe, expect, it } from "vitest";
import { createGrammarLedger } from "@/components/chat/grammar-ledger";
import type { SilentError } from "@/domain/chat/silent-error";

const err = (original: string): SilentError => ({ label: "grammar", original, corrected: `${original}!` });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("createGrammarLedger", () => {
  it("settled espera el chequeo en cola y devuelve también sus errores", async () => {
    const ledger = createGrammarLedger();
    ledger.record(Promise.resolve([err("a")]));
    const tarde = deferred<SilentError[]>();
    ledger.record(tarde.promise);

    const cierre = ledger.settled();
    tarde.resolve([err("b")]);

    expect((await cierre).map((e) => e.original)).toEqual(["a", "b"]);
  });

  it("un chequeo que falla no bloquea ni agrega errores", async () => {
    const ledger = createGrammarLedger();
    ledger.record(Promise.reject(new Error("motor caído")));
    ledger.record(Promise.resolve([err("c")]));
    expect((await ledger.settled()).map((e) => e.original)).toEqual(["c"]);
  });

  it("con tope: un chequeo colgado no deja el cierre esperando para siempre", async () => {
    const ledger = createGrammarLedger();
    ledger.record(Promise.resolve([err("d")]));
    ledger.record(new Promise<SilentError[]>(() => {}));
    expect((await ledger.settled(10)).map((e) => e.original)).toEqual(["d"]);
  });

  it("parte de los errores restaurados de la sesión", async () => {
    const ledger = createGrammarLedger([err("viejo")]);
    expect((await ledger.settled()).map((e) => e.original)).toEqual(["viejo"]);
  });
});
