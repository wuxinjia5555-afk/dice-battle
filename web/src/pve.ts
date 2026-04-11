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
import { mountBoard, waitForTarget, showFloatingNumber } from "./ui.js";
import { showDiceRoll } from "./dice.js";

const rng = makeRng();
let state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
state = beginMatch(state, rng, DEFAULT_SKILLS);

const PVE_NAMES: Record<string, string> = { A: "玩家A", B: "王哲" };

/**
 * 播放骰子动画序列。
 * humanRole: 该角色的骰子需要玩家点击确认，其余自动播放。
 */
async function playRolls(
  app: HTMLElement,
  rolls: RollEvent[],
  humanRole?: "A" | "B",
): Promise<void> {
  for (const r of rolls) {
    const confirm = humanRole != null && r.player === humanRole;
    if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `${PVE_NAMES[r.player]} 攻击骰`, 2000, { confirm });
    } else if (r.kind === "ap_roll") {
      await showDiceRoll(
        app,
        r.dice,
        `${PVE_NAMES[r.player]} 行动力 · 第 ${r.majorRound} 会合`,
        3000,
        { confirm },
      );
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

        // pass 可能触发新大会合 AP 骰（玩家的需确认，王哲的自动）
        await playRolls(app, state.rollLog.slice(prevLen), "A");
        render({ animNewRound: state.majorRound > prevMR });

        // 王哲回合
        const prevHpA = state.hp.A;
        const aiRolls = runAiUntilHuman();
        await playRolls(app, aiRolls); // 王哲不需要确认
        const aiDamage = prevHpA - state.hp.A;
        render({ animHit: aiDamage > 0 ? "A" : undefined });
        if (aiDamage > 0) showFloatingNumber(app, "A", aiDamage, "damage");
      },
      onSkill: async (id) => {
        const target = "B"; // 玩家永远打王哲
        const prevHpB = state.hp.B;
        const prevLen = state.rollLog.length;
        const prevMR = state.majorRound;

        applyAction(state, { type: "use_skill", skillId: id }, rng, DEFAULT_SKILLS);
        const damage = prevHpB - state.hp.B;

        // 1. 玩家攻击骰（需确认）
        await playRolls(app, state.rollLog.slice(prevLen), "A");

        // 2. 点击王哲确认攻击
        await waitForTarget(app, target, "⚔️ 点击王哲攻击！");

        // 3. 渲染 + 飘字
        render({ animHit: target, animNewRound: state.majorRound > prevMR });
        showFloatingNumber(app, target, damage, "damage");

        // 4. 王哲回合
        const prevHpA = state.hp.A;
        const aiRolls = runAiUntilHuman();
        await playRolls(app, aiRolls); // 王哲不需要确认
        const aiDamage = prevHpA - state.hp.A;
        render({ animHit: aiDamage > 0 ? "A" : undefined });
        if (aiDamage > 0) showFloatingNumber(app, "A", aiDamage, "damage");
      },
      onNewGame: async () => {
        state = createGame({ maxHp: DEFAULT_MAX_HP, maxMajorRounds: DEFAULT_MAX_MAJOR_ROUNDS });
        state = beginMatch(state, rng, DEFAULT_SKILLS);
        render();
        await playRolls(app, state.rollLog.slice(0), "A");
        render({ animNewRound: true });
      },
    });
  }

  (async () => {
    render();
    await playRolls(app, initRolls, "A");
    render({ animNewRound: true });
  })();
}
