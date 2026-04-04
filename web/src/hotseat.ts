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
import { mountBoard } from "./ui.js";
import { showDiceRoll } from "./dice.js";

const rng = makeRng();
let state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
state = beginMatch(state, rng, DEFAULT_SKILLS);

async function playRolls(app: HTMLElement, rolls: RollEvent[]): Promise<void> {
  for (const r of rolls) {
    if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `玩家${r.player} 攻击骰`, 4000);
    } else if (r.kind === "ap_roll") {
      await showDiceRoll(app, r.dice, `玩家${r.player} 行动力 · 第 ${r.majorRound} 会合`, 3000);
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
        const prevLen = state.rollLog.length;
        const target: "A" | "B" = state.currentActor === "A" ? "B" : "A";
        const prevMR = state.majorRound;
        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        await playRolls(app, state.rollLog.slice(prevLen));
        render({ animHit: target, animNewRound: state.majorRound > prevMR });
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

  // 先渲染棋盘，再播放初始 AP 骰动画
  (async () => {
    render();
    await playRolls(app, initRolls);
    render({ animNewRound: true });
  })();
}
