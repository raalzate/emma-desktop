import { describe, it, expect } from "vitest";
import { checkA1Reply } from "../a1-reply-check";
import { checkA2Reply } from "../a2-reply-check";
import { plainWordingFor } from "../plain-wording";

// #402: Gemma local respeta el largo pero repite coloquialismos aunque el prompt
// los prohíba y los nombre (registro A1 31/48 antes y después). Estas son las
// líneas reales del banco del 2026-12-14.
describe("plainWordingFor — redacción llana para los niveles iniciales", () => {
  it.each([
    ["See you later, Raul. Have a good one!", "See you later, Raul. Have a good day!"],
    ["Serverless is a hot topic right now.", "Serverless is a popular topic right now."],
    ["Yeah, I saw it. It was a tricky one.", "Yeah, I saw it. It was a hard one."],
    ["Got it. What do you do today?", "Okay. What do you do today?"],
    ["Hi Raul. Come in. What is on your mind?", "Hi Raul. Come in. What do you want to talk about?"],
    ["I hear you. The weather is nice today.", "I understand. The weather is nice today."],
    ["See you around, Raul.", "See you later, Raul."],
    ["That is a big move for a payments service.", "That is a big change for a payments service."],
    ["Okay, a failed test is frustrating, but we can look at it together.", "Okay, a failed test is hard, but we can look at it together."],
  ])("A2: «%s»", (reply, plain) => {
    expect(plainWordingFor("A2", reply)).toBe(plain);
    expect(checkA2Reply(plain).violations).toEqual([]);
  });

  it.each([
    ["Yes, I have time now. What have you tried so far?", "Yes, I have time now. What did you try?"],
    ["That is a common issue. What specific help do you need from me?", "That is a common issue. What help do you need from me?"],
    ["I am tired too. The staging deployment was tough.", "I am tired too. The staging deployment was hard."],
    ["Okay, Raul. Let me know what you find out.", "Okay, Raul. Tell me what you find."],
    // #405: redacción del modelo local que el juez reprobó en A1.
    ["Nice to meet you too, Raul. Which talk brought you here today?", "Nice to meet you too, Raul. Which talk do you want to see today?"],
    ["Serverless is huge right now. Who do you want to meet here?", "Serverless is very popular right now. Who do you want to meet here?"],
    ["Serverless is a big thing right now.", "Serverless is very popular right now."],
    ["A timeout error points to a network issue.", "A timeout error can be a network issue."],
    ["Yes, let's connect on LinkedIn. I look forward to seeing your work.", "Yes, let's connect on LinkedIn. I want to see your work."],
    ["Hi Raul! Ready for our daily standup? Let's keep this quick.", "Hi Raul! Ready for our daily standup? This is a short meeting."],
    ["It sounds like you are building some serious stuff.", "I think you are building some important things."],
  ])("A1 además: «%s»", (reply, plain) => {
    expect(plainWordingFor("A1", reply)).toBe(plain);
    expect(checkA1Reply(plain).violations).toEqual([]);
  });

  it("A2 conserva «so far» y «specific»: son de su nivel", () => {
    const reply = "What specific help do you need? What have you tried so far?";
    expect(plainWordingFor("A2", reply)).toBe(reply);
  });

  it("respeta la mayúscula al inicio de oración y la minúscula a mitad", () => {
    expect(plainWordingFor("A2", "Tricky bug. It is tricky.")).toBe("Hard bug. It is hard.");
  });

  it("no toca palabras que contienen el coloquialismo", () => {
    expect(plainWordingFor("A1", "I forgot it at home.")).toBe("I forgot it at home.");
  });

  it.each(["B1", "B2", "C1"] as const)("%s queda intacto: ahí los coloquialismos son parte del registro", (level) => {
    const reply = "Got it. That was a tricky one, have a good one!";
    expect(plainWordingFor(level, reply)).toBe(reply);
  });

  it("un nivel desconocido no cambia nada", () => {
    expect(plainWordingFor("??", "Got it.")).toBe("Got it.");
  });
});
