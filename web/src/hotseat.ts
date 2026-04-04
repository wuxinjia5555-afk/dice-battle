import {
  createGame,
  beginMatch,
  applyAction,
  DEFAULT_SKILLS,
  makeRng,
  DEFAULT_MAX_HP,
  DEFAULT_MAX_MAJOR_ROUNDS,
} from "@dice-battle/engine";
import { mountBoard } from "./ui.js";

const rng = makeRng();
let state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
state = beginMatch(state, rng, DEFAULT_SKILLS);

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function initHotseat() {
  const app = document.querySelector<HTMLDivElement>("#app")!;

  function render(opts?: { animHit?: "A" | "B"; animNewRound?: boolean }) {
    mountBoard(app, {
      modeLabel: "热座 1v1",
      animHit: opts?.animHit,
      animNewRound: opts?.animNewRound,
      getState: () => state,
      onPass: async () => {
        const prevMR = state.majorRound;
        applyAction(state, { type: "pass" }, rng, DEFAULT_SKILLS);
        await delay(350);
        render({ animNewRound: state.majorRound > prevMR });
      },
      onSkill: async (id) => {
        const target = state.currentActor === "A" ? "B" : "A";
        const prevMR = state.majorRound;
        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        await delay(350);
        render({ animHit: target, animNewRound: state.majorRound > prevMR });
      },
      onNewGame: () => {
        state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
        state = beginMatch(state, rng, DEFAULT_SKILLS);
        render({ animNewRound: true });
      },
    });
  }

  render();
}
