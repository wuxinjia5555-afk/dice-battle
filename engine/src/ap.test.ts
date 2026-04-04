import { describe, it, expect } from "vitest";
import { apDiceCount, apFromDice } from "./types.js";
import { createGame, beginMatch, applyAction } from "./game.js";
import { DEFAULT_SKILLS } from "./skills.js";
import { makeRng } from "./rng.js";

describe("ap rules", () => {
  it("apFromDice is sum * 2", () => {
    expect(apFromDice([3])).toBe(6);
    expect(apFromDice([3, 4])).toBe(14);
  });
  it("apDiceCount by major round", () => {
    expect(apDiceCount(1)).toBe(1);
    expect(apDiceCount(4)).toBe(2);
    expect(apDiceCount(8)).toBe(3);
  });
});

describe("actionSeq", () => {
  it("increments on pass", () => {
    const rng = makeRng();
    let s = createGame();
    s = beginMatch(s, rng, DEFAULT_SKILLS);
    expect(s.actionSeq).toBe(0);
    applyAction(s, { type: "pass" }, rng, DEFAULT_SKILLS);
    expect(s.actionSeq).toBe(1);
  });
});
