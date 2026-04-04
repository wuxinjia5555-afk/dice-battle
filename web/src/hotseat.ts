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
let state = createGame({
  maxHp: DEFAULT_MAX_HP,
  maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS,
});
state = beginMatch(state, rng, DEFAULT_SKILLS);

export function initHotseat() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  function render() {
    mountBoard(app, {
      modeLabel: "热座 1v1",
      getState: () => state,
      onPass: () => {
        applyAction(state, { type: "pass" }, rng, DEFAULT_SKILLS);
        render();
      },
      onSkill: (id) => {
        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        render();
      },
      onNewGame: () => {
        state = createGame({
          maxHp: DEFAULT_MAX_HP,
          maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS,
        });
        state = beginMatch(state, rng, DEFAULT_SKILLS);
        render();
      },
    });
  }
  render();
}
