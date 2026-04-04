import type { GameState } from "@dice-battle/engine";
import { DEFAULT_SKILLS } from "@dice-battle/engine";

export type BoardHandlers = {
  modeLabel: string;
  /** 仅联机：当前客户端扮演的角色；热座/PvE 不传 */
  playerRole?: "A" | "B" | null;
  getState: () => GameState;
  onPass: () => void;
  onSkill: (skillId: string) => void;
  onNewGame?: () => void;
};

export function mountBoard(app: HTMLElement, h: BoardHandlers): void {
  const state = h.getState();
  const skills = DEFAULT_SKILLS;
  const w = state.winner;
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
        return `[AP] ${r.player} [${r.dice.join(",")}] → ${r.ap}`;
      }
      return `[技] ${r.player} ${r.skillId} 掷${r.skillRoll}+${r.damageFlat}=${r.damage}`;
    })
    .join("\n");

  app.innerHTML = `
    <h1>骰子对战 · ${h.modeLabel}</h1>
    <div class="panel">
      <div class="row">
        <span class="tag">大会合</span><strong>${state.majorRound}</strong>
        <span class="tag">行动权</span><strong>${actor}</strong>
        <span class="tag">actionSeq</span><strong>${state.actionSeq}</strong>
        <span class="tag">状态</span><strong>${over ? "结束" : state.grandRoundActive ? "大回合中" : "—"}</strong>
      </div>
      <div class="row" style="margin-top:0.75rem">
        <div><span class="tag">玩家 A</span> <span class="hp-a">HP ${state.hp.A}</span> · AP ${state.ap.A}</div>
        <div><span class="tag">玩家 B</span> <span class="hp-b">HP ${state.hp.B}</span> · AP ${state.ap.B}</div>
      </div>
      ${over ? `<p>结果：<strong>${w === null ? "平局" : "玩家 " + w + " 胜"}</strong></p>` : ""}
      <div class="actions" style="margin-top:0.75rem">
        <button class="pass" ${!canInput ? "disabled" : ""} data-act="pass">不想行动 (Pass)</button>
        ${skills
          .map(
            (s) =>
              `<button class="primary" ${!canInput || !afford(s.id) ? "disabled" : ""} data-skill="${s.id}">${s.name} (${s.cost} AP)</button>`,
          )
          .join("")}
      </div>
      ${
        h.onNewGame
          ? `<div style="margin-top:0.75rem"><button type="button" id="new-game">新开一局</button></div>`
          : ""
      }
    </div>
    <div class="panel">
      <div class="tag">掷骰明细（最近）</div>
      <div class="log">${rollsHtml || "—"}</div>
    </div>
    <div class="panel">
      <div class="tag">战报</div>
      <div class="log">${state.log.slice(-40).join("\n")}</div>
    </div>
  `;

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
