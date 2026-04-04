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
import { mountBoard } from "./ui.js";

const rng = makeRng();
let state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
state = beginMatch(state, rng, DEFAULT_SKILLS);

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function runAiUntilHuman() {
  while (state.phase === "playing" && state.grandRoundActive && state.currentActor === "B") {
    const a = chooseAiAction(state, DEFAULT_SKILLS, rng);
    applyAction(state, a, rng, DEFAULT_SKILLS);
  }
}

export function initPvE() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  runAiUntilHuman();

  function render(opts?: { animHit?: "A" | "B"; animNewRound?: boolean }) {
    mountBoard(app, {
      modeLabel: "PvE（你=A，AI=B）",
      playerRole: "A",
      animHit: opts?.animHit,
      animNewRound: opts?.animNewRound,
      getState: () => state,
      onPass: async () => {
        const prevMR = state.majorRound;
        applyAction(state, { type: "pass" }, rng, DEFAULT_SKILLS);
        // 先显示玩家行动结果
        render({ animNewRound: state.majorRound > prevMR });
        await delay(500);
        // 再执行 AI
        const prevHpA = state.hp.A;
        runAiUntilHuman();
        render({ animHit: state.hp.A < prevHpA ? "A" : undefined });
      },
      onSkill: async (id) => {
        const prevMR = state.majorRound;
        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        // 先显示玩家攻击动画
        render({ animHit: "B", animNewRound: state.majorRound > prevMR });
        await delay(500);
        // 再执行 AI
        const prevHpA = state.hp.A;
        runAiUntilHuman();
        render({ animHit: state.hp.A < prevHpA ? "A" : undefined });
      },
      onNewGame: () => {
        state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
        state = beginMatch(state, rng, DEFAULT_SKILLS);
        runAiUntilHuman();
        render({ animNewRound: true });
      },
    });
  }

  render();
}
