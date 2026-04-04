import type { GameState, GameAction } from "./game.js";
import type { SkillDef } from "./types.js";
import type { Rng } from "./rng.js";
/** 简单 AI：优先用能支付的最高费技能，否则 Pass */
export function chooseAiAction(
  state: GameState,
  skills: SkillDef[],
  _rng: Rng,
): GameAction {
  if (state.phase !== "playing" || !state.grandRoundActive) {
    return { type: "pass" };
  }
  const actor = state.currentActor;
  const ap = state.ap[actor];
  const affordable = skills.filter((s) => s.cost <= ap);
  if (affordable.length === 0) return { type: "pass" };
  affordable.sort((a, b) => b.cost - a.cost);
  const pick = affordable[0];
  return { type: "use_skill", skillId: pick.id };
}
