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
let state = createGame({
  maxHp: DEFAULT_MAX_HP,
  maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS,
});
state = beginMatch(state, rng, DEFAULT_SKILLS);

function runAiUntilHuman() {
  while (
    state.phase === "playing" &&
    state.grandRoundActive &&
    state.currentActor === "B"
  ) {
    const a = chooseAiAction(state, DEFAULT_SKILLS, rng);
    applyAction(state, a, rng, DEFAULT_SKILLS);
  }
}

export function initPvE() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  runAiUntilHuman();

  function render() {
    mountBoard(app, {
      modeLabel: "PvE（你=A，AI=B）",
      playerRole: "A",
      getState: () => state,
      onPass: () => {
        applyAction(state, { type: "pass" }, rng, DEFAULT_SKILLS);
        runAiUntilHuman();
        render();
      },
      onSkill: (id) => {
        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        runAiUntilHuman();
        render();
      },
      onNewGame: () => {
        state = createGame({
          maxHp: DEFAULT_MAX_HP,
          maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS,
        });
        state = beginMatch(state, rng, DEFAULT_SKILLS);
        runAiUntilHuman();
        render();
      },
    });
  }
  render();
}
