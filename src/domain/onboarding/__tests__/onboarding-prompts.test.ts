import { describe, it, expect } from "vitest";
import { getQuestion } from "../onboarding-prompts";

describe("onboarding-prompts — getQuestion", () => {
  it("devuelve la pregunta principal (attempt 0) del paso name", () => {
    expect(getQuestion("name", {}, 0)).toMatch(/what's your name/);
  });

  it("devuelve el reintento más suave (attempt 1)", () => {
    expect(getQuestion("name", {}, 1)).toMatch(/Just your first name/);
  });

  it("usa 0 como attempt por defecto", () => {
    expect(getQuestion("name", {})).toBe(getQuestion("name", {}, 0));
  });

  it("personaliza con el contexto ya recogido", () => {
    expect(getQuestion("age", { name: "Ada" }, 0)).toMatch(/Great to meet you, Ada/);
  });

  it("admite el paso especial 'resume' como saludo al retomar", () => {
    expect(getQuestion("resume", { name: "Ada" }, 0)).toMatch(/Welcome back, Ada/);
  });

  it("lanza error ante un paso desconocido", () => {
    expect(() => getQuestion("english_level", {}, 0)).toThrow(/Unknown step/);
  });

  it("lanza error ante un attempt inválido", () => {
    expect(() => getQuestion("name", {}, 2)).toThrow(/Invalid attempt/);
  });
});
