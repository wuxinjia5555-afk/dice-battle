import type { GameState } from "@dice-battle/engine";
import { DEFAULT_SKILLS } from "@dice-battle/engine";

export type BoardHandlers = {
  modeLabel: string;
  playerRole?: "A" | "B" | null;
  playerNames?: { A: string; B: string };
  animHit?: "A" | "B";
  animNewRound?: boolean;
  getState: () => GameState;
  onPass: () => void;
  onSkill: (skillId: string) => void;
  onNewGame?: () => void;
};

const MAX_HP = 120;

function hpBar(hp: number, cls: string): string {
  const pct = Math.max(0, Math.min(100, (hp / MAX_HP) * 100));
  return `<div class="hp-bar-bg"><div class="hp-bar ${cls}" style="width:${pct}%"></div></div>`;
}

function playerCard(
  id: "A" | "B",
  hp: number,
  ap: number,
  isActor: boolean,
  hpCls: string,
  barCls: string,
  name: string,
): string {
  return `
    <div class="player-card ${isActor ? "active" : ""}" data-player="${id}">
      <div class="player-header">
        <span class="player-name">${name}</span>
        ${isActor ? '<span class="turn-badge">行动中</span>' : ""}
      </div>
      ${hpBar(hp, barCls)}
      <div class="player-stats">
        <span class="${hpCls}">HP <strong>${Math.max(0, hp)}</strong> <span class="stat-max">/ ${MAX_HP}</span></span>
      </div>
      <div class="ap-display">
        <span class="ap-icon">⚡</span>
        <span class="ap-value">${ap}</span>
        <span class="ap-unit">AP</span>
      </div>
    </div>`;
}

export function mountBoard(app: HTMLElement, h: BoardHandlers): void {
  const state = h.getState();
  const skills = DEFAULT_SKILLS;
  const names = h.playerNames ?? { A: "玩家 A", B: "玩家 B" };
  const over = state.phase === "game_over";
  const actor = state.currentActor;
  const canAct = !over && state.grandRoundActive;
  const ap = state.ap[actor];
  const myTurn = h.playerRole == null || h.playerRole === actor;
  const canInput = canAct && myTurn;

  const afford = (id: string) => {
    const s = skills.find((x) => x.id === id);
    return s ? ap >= s.cost : false;
  };

  const rollsHtml = state.rollLog
    .slice(-12)
    .map((r) => {
      if (r.kind === "ap_roll") {
        return `🎲 玩家${r.player} 掷AP [${r.dice.join(", ")}] → 获得 ${r.ap} AP`;
      }
      return `⚔️ 玩家${r.player} 使用 ${r.skillId}：${r.skillRoll} + ${r.damageFlat} = ${r.damage} 伤害`;
    })
    .join("\n");

  const waitMsg =
    !over && !myTurn && h.playerRole != null
      ? `<div class="waiting">等待对方行动…</div>`
      : "";

  const phaseText = over
    ? `<div class="result-banner">${state.winner === null ? "⚖️ 平局" : `🏆 玩家 ${state.winner} 获胜！`}</div>`
    : !state.grandRoundActive
      ? `<div class="phase-info">等待下一大会合…</div>`
      : "";

  app.innerHTML = `
    <div class="top-bar">
      <a class="btn-home" href="/">← 返回主页</a>
      <h1>⚔️ 王哲游戏 <span class="mode-label">${h.modeLabel}</span></h1>
    </div>
    <div class="round-info">第 <strong>${state.majorRound}</strong> 大会合</div>

    ${phaseText}

    <div class="players-row">
      ${playerCard("A", state.hp.A, state.ap.A, actor === "A", "hp-a", "bar-a", names.A)}
      <div class="vs">VS</div>
      ${playerCard("B", state.hp.B, state.ap.B, actor === "B", "hp-b", "bar-b", names.B)}
    </div>

    ${waitMsg}

    <div class="panel">
      <div class="panel-title">行动</div>
      <div class="actions">
        <button class="btn-pass" ${!canInput ? "disabled" : ""} data-act="pass">
          跳过 (Pass)
        </button>
        ${skills
          .map(
            (s) => `
          <button class="btn-skill" ${!canInput || !afford(s.id) ? "disabled" : ""} data-skill="${s.id}">
            <span class="skill-name">${s.name}</span>
            <span class="skill-dmg">🎲d6+${s.damageFlat}</span>
            <span class="skill-cost">⚡${s.cost} AP</span>
          </button>`,
          )
          .join("")}
      </div>
      ${h.onNewGame ? `<button type="button" class="btn-new" id="new-game">🔄 新开一局</button>` : ""}
    </div>

    <div class="panel">
      <div class="panel-title">掷骰记录</div>
      <div class="log">${rollsHtml || "—"}</div>
    </div>

    <div class="panel">
      <div class="panel-title">战报</div>
      <div class="log">${state.log.slice(-40).join("\n") || "—"}</div>
    </div>
  `;

  // 动画：受击抖动
  if (h.animHit) {
    const card = app.querySelector<HTMLElement>(`[data-player="${h.animHit}"]`);
    if (card) {
      requestAnimationFrame(() => {
        card.classList.add("anim-shake");
        card.addEventListener("animationend", () => card.classList.remove("anim-shake"), { once: true });
      });
    }
  }

  // 动画：新大会合闪光
  if (h.animNewRound) {
    app.querySelectorAll<HTMLElement>(".player-card").forEach((card) => {
      requestAnimationFrame(() => {
        card.classList.add("anim-pulse");
        card.addEventListener("animationend", () => card.classList.remove("anim-pulse"), { once: true });
      });
    });
  }

  app.querySelector('[data-act="pass"]')?.addEventListener("click", () => {
    if (!canInput) return;
    h.onPass();
  });
  skills.forEach((s) => {
    app.querySelector(`[data-skill="${s.id}"]`)?.addEventListener("click", () => {
      if (!canInput || !afford(s.id)) return;
      h.onSkill(s.id);
    });
  });
  if (h.onNewGame) {
    app.querySelector("#new-game")?.addEventListener("click", () => h.onNewGame?.());
  }
}
