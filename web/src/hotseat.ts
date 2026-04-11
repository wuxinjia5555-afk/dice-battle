import {
  createGame,
  beginMatch,
  applyAction,
  DEFAULT_SKILLS,
  makeRng,
  DEFAULT_MAX_HP,
  DEFAULT_MAX_MAJOR_ROUNDS,
} from "@dice-battle/engine";
import type { RollEvent } from "@dice-battle/engine";
import { mountBoard, waitForTarget, showFloatingNumber } from "./ui.js";
import { showDiceRoll } from "./dice.js";

const rng = makeRng();
let state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
state = beginMatch(state, rng, DEFAULT_SKILLS);

// 热座双方都是真人，全部骰子都需要确认
async function playRolls(app: HTMLElement, rolls: RollEvent[], confirm = true): Promise<void> {
  for (const r of rolls) {
    if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `玩家${r.player} 攻击骰`, 2000, { confirm });
    } else if (r.kind === "ap_roll") {
      await showDiceRoll(app, r.dice, `玩家${r.player} 行动力 · 第 ${r.majorRound} 会合`, 3000, { confirm });
    }
  }
}

export function initHotseat() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  const initRolls = state.rollLog.slice(0);

  function render(opts?: { animHit?: "A" | "B"; animNewRound?: boolean }) {
    mountBoard(app, {
      modeLabel: "热座 1v1",
      animHit: opts?.animHit,
      animNewRound: opts?.animNewRound,
      getState: () => state,
      onPass: async () => {
        const prevLen = state.rollLog.length;
        const prevMR = state.majorRound;
        applyAction(state, { type: "pass" }, rng, DEFAULT_SKILLS);
        await playRolls(app, state.rollLog.slice(prevLen));
        render({ animNewRound: state.majorRound > prevMR });
      },
      onSkill: async (id) => {
        const actor = state.currentActor;
        const target: "A" | "B" = actor === "A" ? "B" : "A";
        const prevHpTarget = state.hp[target];
        const prevLen = state.rollLog.length;
        const prevMR = state.majorRound;

        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        const damage = prevHpTarget - state.hp[target];

        // 1. 掷骰子（需确认）
        await playRolls(app, state.rollLog.slice(prevLen));

        // 2. 点击对手确认攻击
        await waitForTarget(app, target, "⚔️ 点击攻击！");

        // 3. 渲染新状态 + 显示飘字
        render({ animHit: target, animNewRound: state.majorRound > prevMR });
        showFloatingNumber(app, target, damage, "damage");
      },
      onNewGame: async () => {
        state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
        state = beginMatch(state, rng, DEFAULT_SKILLS);
        render();
        await playRolls(app, state.rollLog.slice(0));
        render({ animNewRound: true });
      },
    });
  }

  (async () => {
    render();
    await playRolls(app, initRolls);
    render({ animNewRound: true });
  })();
}
