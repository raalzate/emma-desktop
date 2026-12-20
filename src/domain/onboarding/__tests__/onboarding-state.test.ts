import { describe, it, expect } from "vitest";
import { ONBOARDING_STEPS } from "../onboarding-state";

describe("onboarding-state — orden de pasos", () => {
  it("mantiene los 6 pasos en el orden fijo esperado", () => {
    expect([...ONBOARDING_STEPS]).toEqual([
      "name",
      "age",
      "role",
      "years_in_role",
      "tech_stack",
      "skills",
    ]);
  });
});
