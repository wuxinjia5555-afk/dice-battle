import {
  makeRng,
  createTactical, beginTacticalRound, applyTactical, getReachable,
} from "@dice-battle/engine";
import type { TPos, TRollEvent, TPlayer } from "@dice-battle/engine";
import { mountTactBoard, waitForCellTarget } from "./tactical-board.js";
import { showDiceRoll } from "./dice.js";
import { showFloatingNumber } from "./ui.js";

const rng = makeRng();
let state = createTactical();

const NAMES = { A: "玩家 A", B: "玩家 B" };

async function playRolls(app: HTMLElement, rolls: TRollEvent[]): Promise<void> {
  // 热座双方都是真人，AP 骰都需确认
  for (const r of rolls) {
    const name = NAMES[r.player];
    if (r.kind === "ap_roll") {
      await showDiceRoll(app, r.dice, `${name} 行动力 · 第 ${r.majorRound} 会合`, 3000, { confirm: true });
    } else if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `${name} 攻击骰`, 2000, { confirm: true });
    }
  }
}

export function initTacticalHotseat() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  let pendingMove: TPos | null = null;

  function render() {
    const actor = state.currentActor;
    mountTactBoard(app, {
      modeLabel: "战棋 · 热座 1v1",
      playerRole: null, // 热座：双方都能操作
      playerNames: NAMES,
      getState: () => state,
      pendingMove,
      onCellClick: (pos) => {
        if (!state.grandRoundActive || state.hasAttackedThisTurn) return;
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
        pendingMove = null;
        const curActor = state.currentActor;
        const target: TPlayer = curActor === "A" ? "B" : "A";
        const prevLen = state.rollLog.length;
        const prevHpTarget = state.hp[target];

        applyTactical(state, { type: "use_skill", skillId }, rng);
        const damage = prevHpTarget - state.hp[target];

        await playRolls(app, state.rollLog.slice(prevLen));
        await waitForCellTarget(app, state.positions[target]);

        render();
        showFloatingNumber(app, target, damage, "damage");
      },
      onPass: async () => {
        pendingMove = null;
        const prevLen = state.rollLog.length;
        applyTactical(state, { type: "pass" }, rng);

        if (!state.grandRoundActive) {
          beginTacticalRound(state, rng);
          render();
          await playRolls(app, state.rollLog.slice(prevLen));
        }
        render();
      },
      onNewGame: async () => {
        pendingMove = null;
        state = createTactical();
        render();
        beginTacticalRound(state, rng);
        await playRolls(app, state.rollLog.slice(0));
        render();
      },
    });
  }

  (async () => {
    state = createTactical();
    beginTacticalRound(state, rng);
    render();
    await playRolls(app, state.rollLog.slice(0));
    render();
  })();
}
