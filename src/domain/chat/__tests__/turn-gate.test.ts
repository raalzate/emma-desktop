/**
 * Compuerta del turno de chat: cuándo se acepta un envío y cuándo una
 * respuesta que llega tarde.
 *
 * El "why" (verificación con TLA-ts, models/chat-turn.tla.ts): con el composer
 * activo mientras se generaba la lección, un turno enviado en ese lapso quedaba
 * fuera de ella, y su respuesta podía llegar con la escena ya cerrada.
 */

import { describe, expect, it } from "vitest";
import { acceptsReply, canSendTurn } from "@/domain/chat/turn-gate";

const libre = { text: "I work at a bank", busy: false, sceneComplete: false, closing: false };

describe("canSendTurn", () => {
  it("acepta un mensaje con contenido en una escena abierta y libre", () => {
    expect(canSendTurn(libre)).toBe(true);
  });

  it("rechaza el envío vacío o solo con espacios", () => {
    expect(canSendTurn({ ...libre, text: "   " })).toBe(false);
  });

  it("rechaza mientras hay un turno en vuelo", () => {
    expect(canSendTurn({ ...libre, busy: true })).toBe(false);
  });

  it("rechaza con la escena cerrada", () => {
    expect(canSendTurn({ ...libre, sceneComplete: true })).toBe(false);
  });

  it("rechaza mientras se genera la lección: ese turno quedaría fuera de ella", () => {
    expect(canSendTurn({ ...libre, closing: true })).toBe(false);
  });
});

describe("acceptsReply", () => {
  it("acepta la respuesta en una escena abierta", () => {
    expect(acceptsReply({ sceneComplete: false, closing: false })).toBe(true);
  });

  it("descarta la respuesta que llega con la escena ya cerrada", () => {
    expect(acceptsReply({ sceneComplete: true, closing: false })).toBe(false);
  });

  it("descarta la respuesta que llega con la lección ya en marcha", () => {
    expect(acceptsReply({ sceneComplete: false, closing: true })).toBe(false);
  });
});
