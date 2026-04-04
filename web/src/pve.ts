import {
  createGame,
  beginMatch,
  applyAction,
  DEFAULT_SKILLS,
  makeRng,
  chooseAiAction,
  DEFAULT_MAX_HP,
  DEFAULT_MAX_MAJOR_ROUNDS,
} from "@dice-battle/engine";
import type { RollEvent } from "@dice-battle/engine";
import { mountBoard } from "./ui.js";
import { showDiceRoll } from "./dice.js";

const rng = makeRng();
let state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
state = beginMatch(state, rng, DEFAULT_SKILLS);

const PVE_NAMES: Record<string, string> = { A: "玩家A", B: "王哲" };

async function playRolls(app: HTMLElement, rolls: RollEvent[]): Promise<void> {
  for (const r of rolls) {
    if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `${PVE_NAMES[r.player]} 攻击骰`, 2000);
    } else if (r.kind === "ap_roll") {
      await showDiceRoll(app, r.dice, `${PVE_NAMES[r.player]} 行动力 · 第 ${r.majorRound} 会合`, 3000);
    }
  }
}

function runAiUntilHuman(): RollEvent[] {
  const prevLen = state.rollLog.length;
  while (state.phase === "playing" && state.grandRoundActive && state.currentActor === "B") {
    const a = chooseAiAction(state, DEFAULT_SKILLS, rng);
    applyAction(state, a, rng, DEFAULT_SKILLS);
  }
  return state.rollLog.slice(prevLen);
}

export function initPvE() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  const initRolls = state.rollLog.slice(0);

  function render(opts?: { animHit?: "A" | "B"; animNewRound?: boolean }) {
    mountBoard(app, {
      modeLabel: "对战王哲（你=A）",
      playerRole: "A",
      playerNames: { A: "玩家 A", B: "王哲" },
      animHit: opts?.animHit,
      animNewRound: opts?.animNewRound,
      getState: () => state,
      onPass: async () => {
        const prevLen = state.rollLog.length;
        const prevMR = state.majorRound;
        applyAction(state, { type: "pass" }, rng, DEFAULT_SKILLS);
        // 显示玩家行动骰（pass 无骰，但可能触发新回合 AP 骰）
        await playRolls(app, state.rollLog.slice(prevLen));
        render({ animNewRound: state.majorRound > prevMR });
        // AI 回合
        const aiRolls = runAiUntilHuman();
        const prevHpA = state.hp.A;
        await playRolls(app, aiRolls);
        render({ animHit: prevHpA > state.hp.A ? "A" : undefined });
      },
      onSkill: async (id) => {
        const prevLen = state.rollLog.length;
        const prevMR = state.majorRound;
        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        // 玩家攻击骰 + 可能的新回合 AP 骰
        await playRolls(app, state.rollLog.slice(prevLen));
        render({ animHit: "B", animNewRound: state.majorRound > prevMR });
        // AI 回合
        const prevHpA = state.hp.A;
        const aiRolls = runAiUntilHuman();
        await playRolls(app, aiRolls);
        render({ animHit: prevHpA > state.hp.A ? "A" : undefined });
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
