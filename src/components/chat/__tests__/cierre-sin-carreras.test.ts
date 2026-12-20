/**
 * Freno de cableado: el cierre de la escena no compite con el turno.
 *
 * Hallazgos de la verificación con TLA-ts (models/chat-turn.tla.ts):
 * - la lección ignoraba los errores de un chequeo gramatical aún en cola;
 * - el composer seguía activo mientras se generaba la lección;
 * - una respuesta podía llegar con la escena ya cerrada;
 * - el recast podía corregir una línea de hace dos turnos.
 *
 * Fuente como texto (técnica de `juez-antes-que-gramatica.test.ts`: no hay
 * render de componentes en el proyecto). Las reglas viven en dominio y se
 * prueban allí; esto fija que los hooks las usen.
 */

import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

describe("cierre de escena sin carreras", () => {
  const session = read("src/components/chat/use-chat-session.ts");
  const finish = read("src/components/chat/use-finish-session.ts");
  const end = read("src/components/chat/use-end-session.ts");
  const pane = read("src/components/chat/chat-pane.tsx");

  it("la lección espera la gramática en cola y usa todos los errores", () => {
    expect(session, "la gramática debe registrarse en el libro de errores").toMatch(/grammarLedger\.current\.record\(/);
    expect(finish, "finish debe esperar los errores pendientes").toMatch(/await a\.errorsSettled\(\)/);
    expect(end, "useEndSession debe pasar errorsSettled al cierre").toMatch(/errorsSettled: a\.errorsSettled/);
    expect(pane).toMatch(/errorsSettled: s\.errorsSettled/);
  });

  it("send rechaza turnos mientras se genera la lección", () => {
    expect(session).toMatch(/canSendTurn\(\{/);
    expect(session, "el guard debe mirar el cierre en curso").toMatch(/closing: closingRef\.current/);
    expect(finish, "finish avisa que el cierre empezó").toMatch(/a\.onStart\?\.\(\)/);
    expect(pane, "el panel marca el cierre en la sesión").toMatch(/onFinishStart: s\.beginClosing/);
  });

  it("el composer se oculta mientras la lección se genera", () => {
    expect(pane).toMatch(/s\.sceneComplete \|\| s\.closing/);
  });

  it("una respuesta que llega con la escena cerrada se descarta", () => {
    expect(session).toMatch(/acceptsReply\(\{/);
  });

  it("el recast solo usa la corrección del turno anterior", () => {
    expect(session).toMatch(/recastForTurn\(pendingRecast\.current, turn\)/);
  });
});
