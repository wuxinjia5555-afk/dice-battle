import {
  makeRng,
  createTactical, beginTacticalRound, applyTactical,
  chooseTacticalAi, getReachable,
} from "@dice-battle/engine";
import type { TPos, TRollEvent } from "@dice-battle/engine";
import { mountTactBoard, waitForCellTarget } from "./tactical-board.js";
import { showDiceRoll } from "./dice.js";
import { showFloatingNumber } from "./ui.js";

const rng = makeRng();
let state = createTactical();

const NAMES = { A: "玩家", B: "王哲" };

async function playRolls(
  app: HTMLElement,
  rolls: TRollEvent[],
  humanRole?: "A" | "B",
): Promise<void> {
  for (const r of rolls) {
    const confirm = humanRole != null && r.player === humanRole;
    const name = NAMES[r.player];
    if (r.kind === "ap_roll") {
      await showDiceRoll(app, r.dice, `${name} 行动力 · 第 ${r.majorRound} 会合`, 3000, { confirm });
    } else if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `${name} 攻击骰`, 2000, { confirm });
    }
  }
}

export function initTacticalPvE() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  let pendingMove: TPos | null = null;

  function render() {
    mountTactBoard(app, {
      modeLabel: "战棋 · 对战王哲",
      playerRole: "A",
      playerNames: NAMES,
      getState: () => state,
      pendingMove,
      onCellClick: (pos) => {
        // 只在轮到玩家且未攻击时才允许选格子
        if (state.currentActor !== "A" || state.hasAttackedThisTurn) return;
        const reachable = getReachable(state);
        if (reachable.some(p => p.x === pos.x && p.y === pos.y)) {
          pendingMove = pos;
          render();
        }
      },
      onConfirmMove: () => {
        if (!pendingMove) return;
        applyTactical(state, { type: "move", to: pendingMove }, rng);
        pendingMove = null;
        render();
      },
      onCancelMove: () => {
        pendingMove = null;
        render();
      },
      onSkill: async (skillId) => {
        if (state.currentActor !== "A") return;
        pendingMove = null;
        const prevLen = state.rollLog.length;
        const prevHpB = state.hp.B;

        applyTactical(state, { type: "use_skill", skillId }, rng);
        const damage = prevHpB - state.hp.B;

        // 骰子动画（玩家需确认）
        await playRolls(app, state.rollLog.slice(prevLen), "A");

        // 点击对手格子确认攻击
        await waitForCellTarget(app, state.positions.B);

        render();
        showFloatingNumber(app, "B", damage, "damage");

        // 王哲回合
        await runAiTurn();
      },
      onPass: async () => {
        pendingMove = null;
        applyTactical(state, { type: "pass" }, rng);
        render();
        await runAiTurn();
        render();
      },
      onNewGame: async () => {
        pendingMove = null;
        state = createTactical();
        render();
        beginTacticalRound(state, rng);
        await playRolls(app, state.rollLog.slice(0), "A");
        render();
      },
    });
  }

  async function runAiTurn() {
    // 循环直到轮到玩家或游戏结束
    while (state.phase === "playing") {
      if (!state.grandRoundActive) {
        // 开始新大会合
        const prevLen = state.rollLog.length;
        beginTacticalRound(state, rng);
        render();
        await playRolls(app, state.rollLog.slice(prevLen), "A");
        render();
        break; // 新回合总是 A 先手
      }
      if (state.currentActor !== "B") break;

      const action = chooseTacticalAi(state, rng);
      const prevLen = state.rollLog.length;
      const prevHpA = state.hp.A;

      applyTactical(state, action, rng);
      render();

      if (action.type === "use_skill") {
        const aiRolls = state.rollLog.slice(prevLen);
        await playRolls(app, aiRolls); // 王哲无需确认
        const aiDmg = prevHpA - state.hp.A;
        render();
        if (aiDmg > 0) showFloatingNumber(app, "A", aiDmg, "damage");
      } else if (action.type === "move") {
        await new Promise<void>(r => setTimeout(r, 450));
      } else {
        // pass — loop back so !grandRoundActive check can start the next round if needed
        continue;
      }
    }
  }

  // 初始化
  (async () => {
    state = createTactical();
    beginTacticalRound(state, rng);
    render();
    await playRolls(app, state.rollLog.slice(0), "A");
    render();
  })();
}
