import type { PlayerId, RollEvent, SkillDef } from "./types.js";
import { apDiceCount, apFromDice } from "./types.js";
import type { Rng } from "./rng.js";
import { getSkill } from "./skills.js";
import { DEFAULT_MAX_HP, DEFAULT_MAX_MAJOR_ROUNDS } from "./balance.js";

export interface GameState {
  phase: "playing" | "game_over";
  winner: PlayerId | null;
  majorRound: number;
  grandRoundActive: boolean;
  hp: Record<PlayerId, number>;
  ap: Record<PlayerId, number>;
  currentActor: PlayerId;
  lastAction: "pass" | "skill" | null;
  startsGrandRound: PlayerId;
  maxMajorRounds: number;
  /** 每次成功处理行动 +1，用于幂等与同步 */
  actionSeq: number;
  /** 掷骰明细（AP、技能） */
  rollLog: RollEvent[];
  log: string[];
}

export type GameAction = { type: "pass" } | { type: "use_skill"; skillId: string };

const OTHER: Record<PlayerId, PlayerId> = { A: "B", B: "A" };

const ROLL_LOG_CAP = 200;

function pushRoll(state: GameState, e: RollEvent) {
  state.rollLog.push(e);
  if (state.rollLog.length > ROLL_LOG_CAP) {
    state.rollLog.splice(0, state.rollLog.length - ROLL_LOG_CAP);
  }
}

function bumpSeq(state: GameState) {
  state.actionSeq += 1;
}

export function createGame(o?: { maxHp?: number; maxMajorRounds?: number }): GameState {
  const maxHp = o?.maxHp ?? DEFAULT_MAX_HP;
  const maxMajorRounds = o?.maxMajorRounds ?? DEFAULT_MAX_MAJOR_ROUNDS;
  return {
    phase: "playing",
    winner: null,
    majorRound: 0,
    grandRoundActive: false,
    hp: { A: maxHp, B: maxHp },
    ap: { A: 0, B: 0 },
    currentActor: "A",
    lastAction: null,
    startsGrandRound: "A",
    maxMajorRounds,
    actionSeq: 0,
    rollLog: [],
    log: [],
  };
}

function rollApDice(rng: Rng, majorRound: number): { dice: number[]; ap: number } {
  const n = apDiceCount(majorRound);
  const dice: number[] = [];
  for (let i = 0; i < n; i++) dice.push(rng.nextInt(1, 6));
  return { dice, ap: apFromDice(dice) };
}

function pushLog(state: GameState, msg: string) {
  state.log.push(msg);
}

function canAffordAny(p: PlayerId, state: GameState, skills: SkillDef[]): boolean {
  const ap = state.ap[p];
  return skills.some((s) => s.cost <= ap);
}

export function startGrandRound(state: GameState, rng: Rng, skills: SkillDef[]): GameState {
  if (state.phase !== "playing") return state;
  state.majorRound += 1;
  if (state.majorRound > state.maxMajorRounds) {
    state.phase = "game_over";
    state.grandRoundActive = false;
    if (state.hp.A > state.hp.B) state.winner = "A";
    else if (state.hp.B > state.hp.A) state.winner = "B";
    else state.winner = null;
    pushLog(state, `已达最大会合 ${state.maxMajorRounds}，对局结束`);
    return state;
  }
  const ra = rollApDice(rng, state.majorRound);
  const rb = rollApDice(rng, state.majorRound);
  pushRoll(state, {
    kind: "ap_roll",
    player: "A",
    majorRound: state.majorRound,
    dice: ra.dice,
    ap: ra.ap,
  });
  pushRoll(state, {
    kind: "ap_roll",
    player: "B",
    majorRound: state.majorRound,
    dice: rb.dice,
    ap: rb.ap,
  });
  state.ap.A = ra.ap;
  state.ap.B = rb.ap;
  state.grandRoundActive = true;
  state.lastAction = null;
  state.currentActor = state.startsGrandRound;
  state.startsGrandRound = OTHER[state.startsGrandRound];
  pushLog(
    state,
    `大会合 ${state.majorRound}：A 掷 [${ra.dice.join(",")}] → AP ${ra.ap}；B 掷 [${rb.dice.join(",")}] → AP ${rb.ap}。先手：${state.currentActor}`,
  );
  if (!canAffordAny("A", state, skills) && !canAffordAny("B", state, skills)) {
    pushLog(state, "双方均无法施放技能，结束本大会合");
    return endGrandRoundAndContinue(state, rng, skills);
  }
  return state;
}

function endGrandRoundAndContinue(state: GameState, rng: Rng, skills: SkillDef[]): GameState {
  state.grandRoundActive = false;
  state.ap.A = 0;
  state.ap.B = 0;
  state.lastAction = null;
  pushLog(state, `第 ${state.majorRound} 大会合结束`);
  if (state.phase !== "playing") return state;
  return startGrandRound(state, rng, skills);
}

function checkWinner(state: GameState): void {
  if (state.hp.A <= 0 || state.hp.B <= 0) {
    state.phase = "game_over";
    state.grandRoundActive = false;
    if (state.hp.A <= 0 && state.hp.B <= 0) state.winner = null;
    else state.winner = state.hp.A > 0 ? "A" : "B";
    pushLog(state, `胜负已分：${state.winner ?? "平局"}`);
  }
}

export function applyAction(
  state: GameState,
  action: GameAction,
  rng: Rng,
  skills: SkillDef[],
): GameState {
  if (state.phase !== "playing" || !state.grandRoundActive) return state;

  const actor = state.currentActor;
  if (action.type === "pass") {
    if (state.lastAction === "pass") {
      pushLog(state, `${actor} Pass，连续两次 Pass，结束本大会合`);
      bumpSeq(state);
      return endGrandRoundAndContinue(state, rng, skills);
    }
    pushLog(state, `${actor} Pass`);
    state.lastAction = "pass";
    state.currentActor = OTHER[actor];
    bumpSeq(state);
    if (!canAffordAny("A", state, skills) && !canAffordAny("B", state, skills)) {
      pushLog(state, "双方均无法施放技能，结束本大会合");
      return endGrandRoundAndContinue(state, rng, skills);
    }
    return state;
  }

  const sk = getSkill(skills, action.skillId);
  if (!sk) return state;
  if (sk.cost > state.ap[actor]) return state;

  const roll = rng.nextInt(1, 6);
  const dmg = roll + sk.damageFlat;
  const target = OTHER[actor];
  pushRoll(state, {
    kind: "skill_roll",
    player: actor,
    skillId: sk.id,
    skillRoll: roll,
    damageFlat: sk.damageFlat,
    damage: dmg,
  });
  state.ap[actor] -= sk.cost;
  state.hp[target] -= dmg;
  pushLog(
    state,
    `${actor} 使用「${sk.name}」(-${sk.cost} AP) 掷 ${roll}+${sk.damageFlat} = ${dmg} 伤害 → ${target} HP ${state.hp[target]}`,
  );
  state.lastAction = "skill";
  state.currentActor = OTHER[actor];
  bumpSeq(state);
  checkWinner(state);
  if (state.hp.A <= 0 || state.hp.B <= 0) return state;
  if (!canAffordAny("A", state, skills) && !canAffordAny("B", state, skills)) {
    pushLog(state, "双方均无法施放技能，结束本大会合");
    return endGrandRoundAndContinue(state, rng, skills);
  }
  return state;
}

export function beginMatch(state: GameState, rng: Rng, skills: SkillDef[]): GameState {
  return startGrandRound(state, rng, skills);
}
