import type { Rng } from "./rng.js";

// ── 类型定义 ──────────────────────────────────────────
export type TPos = { x: number; y: number };
export type TTerrain = "normal" | "high_ground" | "cover" | "lava";
export type TPlayer = "A" | "B";

export type TSkill = {
  id: string;
  name: string;
  cost: number;
  minRange: number; // 0 = self (block)
  maxRange: number;
  damageFlat: number;
  effect?: "burn" | "block";
  pierceCover?: boolean;
  snipeBonus?: boolean; // +3 damage per distance unit
};

export type TStatusEffect =
  | { type: "burn"; remaining: number; value: number }
  | { type: "block"; value: number };

export type TRollEvent =
  | { kind: "ap_roll"; player: TPlayer; dice: number[]; ap: number; majorRound: number }
  | { kind: "skill_roll"; player: TPlayer; skillId: string; skillRoll: number; damageFlat: number; damage: number };

export type TState = {
  hp: Record<TPlayer, number>;
  ap: Record<TPlayer, number>;
  maxHp: number;
  positions: Record<TPlayer, TPos>;
  currentActor: TPlayer;
  phase: "playing" | "game_over";
  majorRound: number;
  grandRoundActive: boolean;
  passCount: number;
  hasAttackedThisTurn: boolean; // 攻击后锁定移动
  statusEffects: Record<TPlayer, TStatusEffect[]>;
  rollLog: TRollEvent[];
  log: string[];
  actionSeq: number;
  winner: TPlayer | null;
  maxMajorRounds: number;
};

export type TAction =
  | { type: "move"; to: TPos }
  | { type: "use_skill"; skillId: string }
  | { type: "pass" };

// ── 地图 ─────────────────────────────────────────────
// 5×5 地图，对称设计
//   0    1    2    3    4
// 0 [ ] [ ] [掩] [ ] [ ]
// 1 [ ] [高] [ ] [高] [ ]
// 2 [A] [ ] [岩] [ ] [B]
// 3 [ ] [高] [ ] [高] [ ]
// 4 [ ] [ ] [掩] [ ] [ ]
export const TMAP: Record<string, TTerrain> = {
  "2,0": "cover",
  "1,1": "high_ground", "3,1": "high_ground",
  "2,2": "lava",
  "1,3": "high_ground", "3,3": "high_ground",
  "2,4": "cover",
};

export const TERRAIN_LABEL: Record<TTerrain, string> = {
  normal: "",
  high_ground: "▲",
  cover: "🧱",
  lava: "🔥",
};

// ── 技能 ─────────────────────────────────────────────
export const TSKILLS: TSkill[] = [
  { id: "heavy_strike", name: "⚔️ 重击",   cost: 3, minRange: 1, maxRange: 1, damageFlat: 8 },
  { id: "slash",        name: "🗡️ 斩击",   cost: 2, minRange: 1, maxRange: 2, damageFlat: 4 },
  { id: "block",        name: "🛡️ 格挡",   cost: 1, minRange: 0, maxRange: 0, damageFlat: 0, effect: "block" },
  { id: "incendiary",   name: "💥 燃烧弹", cost: 3, minRange: 2, maxRange: 4, damageFlat: 3, effect: "burn" },
  { id: "pierce_arrow", name: "🏹 穿透箭", cost: 2, minRange: 3, maxRange: 5, damageFlat: 5, pierceCover: true },
  { id: "snipe",        name: "🎯 狙击",   cost: 3, minRange: 4, maxRange: 5, damageFlat: 2, snipeBonus: true },
];

// ── 辅助函数 ──────────────────────────────────────────
export function tpos(x: number, y: number): TPos { return { x, y }; }

export function tdist(a: TPos, b: TPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function tterrain(p: TPos): TTerrain {
  return TMAP[`${p.x},${p.y}`] ?? "normal";
}

function other(p: TPlayer): TPlayer { return p === "A" ? "B" : "A"; }

// ── 创建游戏 ──────────────────────────────────────────
export function createTactical(opts: { maxHp?: number; maxMajorRounds?: number } = {}): TState {
  return {
    hp:        { A: opts.maxHp ?? 120, B: opts.maxHp ?? 120 },
    ap:        { A: 0, B: 0 },
    maxHp:     opts.maxHp ?? 120,
    positions: { A: tpos(0, 2), B: tpos(4, 2) },
    currentActor:         "A",
    phase:               "playing",
    majorRound:          0,
    grandRoundActive:    false,
    passCount:           0,
    hasAttackedThisTurn: false,
    statusEffects: { A: [], B: [] },
    rollLog: [],
    log:     [],
    actionSeq: 0,
    winner:    null,
    maxMajorRounds: opts.maxMajorRounds ?? 10,
  };
}

// ── 开始新大会合（掷 AP 骰） ──────────────────────────
export function beginTacticalRound(state: TState, rng: Rng): void {
  state.majorRound++;
  state.grandRoundActive = true;
  state.passCount = 0;
  state.currentActor = "A";
  state.hasAttackedThisTurn = false;

  // 燃烧结算
  for (const p of ["A", "B"] as TPlayer[]) {
    for (const eff of state.statusEffects[p]) {
      if (eff.type === "burn") {
        state.hp[p] = Math.max(0, state.hp[p] - eff.value);
        state.log.push(`${p} 燃烧 -${eff.value} HP`);
      }
    }
    state.statusEffects[p] = state.statusEffects[p]
      .map(e => e.type === "burn" ? { ...e, remaining: e.remaining - 1 } : e)
      .filter(e => e.type !== "burn" || (e as Extract<TStatusEffect, { type: "burn" }>).remaining > 0);
  }

  // 掷 AP 骰（3 颗）
  for (const p of ["A", "B"] as TPlayer[]) {
    const dice = [rng.nextInt(1, 6), rng.nextInt(1, 6), rng.nextInt(1, 6)];
    const ap = dice.reduce((a, b) => a + b, 0);
    state.ap[p] = ap;
    state.rollLog.push({ kind: "ap_roll", player: p, dice, ap, majorRound: state.majorRound });
    state.log.push(`${p} 掷骰 [${dice}] → ${ap} AP`);
  }

  checkOver(state);
}

function checkOver(state: TState): void {
  if (state.hp.A <= 0 || state.hp.B <= 0 || state.majorRound > state.maxMajorRounds) {
    state.phase = "game_over";
    state.grandRoundActive = false;
    if (state.hp.A > 0 && state.hp.B <= 0)       state.winner = "A";
    else if (state.hp.B > 0 && state.hp.A <= 0)  state.winner = "B";
    else if (state.hp.A > state.hp.B)             state.winner = "A";
    else if (state.hp.B > state.hp.A)             state.winner = "B";
    else                                           state.winner = null;
  }
}

// ── 执行行动 ──────────────────────────────────────────
export function applyTactical(state: TState, action: TAction, rng: Rng): void {
  if (state.phase !== "playing") return;

  const actor = state.currentActor;
  const opp = other(actor);

  // ── 移动 ──
  if (action.type === "move") {
    if (!state.grandRoundActive) return;
    if (state.hasAttackedThisTurn) return; // 攻击后禁止移动
    const { to } = action;
    if (to.x < 0 || to.x > 4 || to.y < 0 || to.y > 4) return;
    if (to.x === state.positions[opp].x && to.y === state.positions[opp].y) return;
    const steps = tdist(state.positions[actor], to);
    if (steps === 0 || steps > state.ap[actor]) return;

    state.ap[actor] -= steps;
    state.positions[actor] = to;

    if (tterrain(to) === "lava") {
      state.hp[actor] = Math.max(0, state.hp[actor] - 3);
      state.log.push(`${actor} 踩入熔岩 -3 HP`);
      checkOver(state);
    }
    state.log.push(`${actor} 移动到 (${to.x},${to.y})`);
    state.actionSeq++;
    return;
  }

  // ── 使用技能 ──
  if (action.type === "use_skill") {
    if (!state.grandRoundActive) return;
    const skill = TSKILLS.find(s => s.id === action.skillId);
    if (!skill || state.ap[actor] < skill.cost) return;

    // 格挡（自buff，无需射程）
    if (skill.effect === "block") {
      state.ap[actor] -= skill.cost;
      state.statusEffects[actor] = state.statusEffects[actor].filter(e => e.type !== "block");
      state.statusEffects[actor].push({ type: "block", value: 8 });
      state.log.push(`${actor} 进入格挡状态（吸收下次 8 伤害）`);
      state.hasAttackedThisTurn = true;
      state.actionSeq++;
      return;
    }

    // 攻击技能：检查射程
    const d = tdist(state.positions[actor], state.positions[opp]);
    if (d < skill.minRange || d > skill.maxRange) return;

    state.ap[actor] -= skill.cost;

    const skillRoll = rng.nextInt(1, 6);

    // 攻击方地形加成
    let bonus = 0;
    const aTerrain = tterrain(state.positions[actor]);
    if (aTerrain === "high_ground") bonus += 4;
    if (aTerrain === "lava")        bonus += 8;
    if (skill.snipeBonus)           bonus += d * 3;

    let damage = Math.max(0, skillRoll + skill.damageFlat + bonus);

    // 防守方地形减伤
    const dTerrain = tterrain(state.positions[opp]);
    if (dTerrain === "cover" && !skill.pierceCover) damage = Math.max(0, damage - 4);
    if (dTerrain === "high_ground")                 damage = Math.max(0, damage - 1);

    // 格挡吸收
    const blockIdx = state.statusEffects[opp].findIndex(e => e.type === "block");
    if (blockIdx >= 0) {
      const b = state.statusEffects[opp][blockIdx] as Extract<TStatusEffect, { type: "block" }>;
      damage = Math.max(0, damage - b.value);
      state.statusEffects[opp].splice(blockIdx, 1);
      state.log.push(`${opp} 格挡吸收伤害`);
    }

    state.hp[opp] = Math.max(0, state.hp[opp] - damage);

    state.rollLog.push({
      kind: "skill_roll",
      player: actor,
      skillId: skill.id,
      skillRoll,
      damageFlat: skill.damageFlat + bonus,
      damage,
    });

    if (skill.effect === "burn" && damage > 0) {
      state.statusEffects[opp] = state.statusEffects[opp].filter(e => e.type !== "burn");
      state.statusEffects[opp].push({ type: "burn", remaining: 3, value: 2 });
      state.log.push(`${opp} 中了燃烧（3 回合 ×2 HP）`);
    }

    state.log.push(`${actor} ${skill.name} → ${skillRoll}+${skill.damageFlat + bonus} = ${damage} 伤害`);
    state.hasAttackedThisTurn = true;
    state.actionSeq++;
    checkOver(state);
    return;
  }

  // ── 跳过 ──
  if (action.type === "pass") {
    state.passCount++;
    state.currentActor = opp;
    state.hasAttackedThisTurn = false;
    if (state.passCount >= 2) {
      state.grandRoundActive = false;
    }
    state.actionSeq++;
  }
}

// ── 工具查询 ──────────────────────────────────────────
export function getReachable(state: TState): TPos[] {
  const actor = state.currentActor;
  if (state.hasAttackedThisTurn || !state.grandRoundActive) return [];
  const ap = state.ap[actor];
  const from = state.positions[actor];
  const opp = state.positions[other(actor)];
  const result: TPos[] = [];
  for (let x = 0; x <= 4; x++) {
    for (let y = 0; y <= 4; y++) {
      if (x === from.x && y === from.y) continue;
      if (x === opp.x && y === opp.y) continue;
      if (tdist(from, tpos(x, y)) <= ap) result.push(tpos(x, y));
    }
  }
  return result;
}

export function skillUsable(state: TState, skillId: string): boolean {
  const skill = TSKILLS.find(s => s.id === skillId);
  if (!skill || !state.grandRoundActive) return false;
  if (state.ap[state.currentActor] < skill.cost) return false;
  if (skill.effect === "block") return true;
  const actor = state.currentActor;
  const d = tdist(state.positions[actor], state.positions[other(actor)]);
  return d >= skill.minRange && d <= skill.maxRange;
}

// ── 王哲 AI ───────────────────────────────────────────
export function chooseTacticalAi(state: TState, rng: Rng): TAction {
  const actor = state.currentActor;
  const opp = other(actor);
  const myPos = state.positions[actor];
  const theirPos = state.positions[opp];
  const ap = state.ap[actor];

  // 已攻击 → 只能再次攻击或 pass
  if (state.hasAttackedThisTurn) {
    const s = TSKILLS.filter(sk => {
      if (ap < sk.cost || sk.effect === "block") return false;
      const d = tdist(myPos, theirPos);
      return d >= sk.minRange && d <= sk.maxRange;
    }).sort((a, b) => b.damageFlat - a.damageFlat)[0];
    if (s) return { type: "use_skill", skillId: s.id };
    return { type: "pass" };
  }

  // 先看能否攻击
  const bestSkill = TSKILLS.filter(sk => {
    if (ap < sk.cost || sk.effect === "block") return false;
    const d = tdist(myPos, theirPos);
    return d >= sk.minRange && d <= sk.maxRange;
  }).sort((a, b) => (b.damageFlat + (b.snipeBonus ? 3 : 0)) - (a.damageFlat + (a.snipeBonus ? 3 : 0)))[0];

  if (bestSkill) return { type: "use_skill", skillId: bestSkill.id };

  // 移动策略
  if (ap > 0) {
    const candidates: { pos: TPos; score: number }[] = [];
    for (let x = 0; x <= 4; x++) {
      for (let y = 0; y <= 4; y++) {
        const p = tpos(x, y);
        if (x === myPos.x && y === myPos.y) continue;
        if (x === theirPos.x && y === theirPos.y) continue;
        const steps = tdist(myPos, p);
        if (steps > ap) continue;
        const terrain = tterrain(p);
        let score = 0;
        const distAfter = tdist(p, theirPos);
        // 优先能打到对手的位置
        if (distAfter <= 2) score += 10;
        else score += Math.max(0, 6 - distAfter);
        if (terrain === "high_ground") score += 3;
        if (terrain === "lava") score -= 3;
        // HP 低时偏向掩体
        if (state.hp[actor] < state.maxHp * 0.4 && terrain === "cover") score += 5;
        candidates.push({ pos: p, score });
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => b.score - a.score);
      return { type: "move", to: candidates[0].pos };
    }
  }

  return { type: "pass" };
}
