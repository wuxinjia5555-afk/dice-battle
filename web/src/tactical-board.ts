import {
  TSKILLS, TERRAIN_LABEL, TMAP, getReachable, skillUsable, tdist,
} from "@dice-battle/engine";
import type { TState, TPos, TPlayer } from "@dice-battle/engine";

export type TactBoardHandlers = {
  modeLabel: string;
  playerRole?: TPlayer | null;
  playerNames: { A: string; B: string };
  getState: () => TState;
  pendingMove: TPos | null;
  onCellClick: (pos: TPos) => void;
  onConfirmMove: () => void;
  onCancelMove: () => void;
  onSkill: (skillId: string) => void;
  onPass: () => void;
  onNewGame?: () => void;
};

const MAX_HP = 120;

function hpPct(hp: number, maxHp: number) {
  return Math.max(0, Math.min(100, (hp / maxHp) * 100));
}
function hpColor(pct: number) {
  return pct > 60 ? "bar-green" : pct > 30 ? "bar-yellow" : "bar-red";
}
function hpTextCls(pct: number) {
  return pct > 60 ? "hp-green" : pct > 30 ? "hp-yellow" : "hp-red";
}

function statusIcons(effects: TState["statusEffects"]["A"]): string {
  return effects.map(e => {
    if (e.type === "burn")  return `<span title="燃烧 剩${e.remaining}回合">🔥</span>`;
    if (e.type === "block") return `<span title="格挡就绪">🛡️</span>`;
    return "";
  }).join("");
}

function playerCardHtml(p: TPlayer, state: TState, name: string): string {
  const hp = state.hp[p];
  const ap = state.ap[p];
  const pct = hpPct(hp, state.maxHp);
  const isActor = state.currentActor === p && state.grandRoundActive;
  return `
    <div class="player-card ${isActor ? "active" : ""}" data-player="${p}">
      <div class="player-header">
        <span class="player-name">${name}</span>
        ${isActor ? '<span class="turn-badge">行动中</span>' : ""}
        <span class="tac-status-icons">${statusIcons(state.statusEffects[p])}</span>
      </div>
      <div class="hp-bar-bg"><div class="hp-bar ${hpColor(pct)} ${pct <= 30 ? "bar-pulse" : ""}" style="width:${pct}%"></div></div>
      <div class="player-stats">
        <span class="${hpTextCls(pct)}">HP <strong>${Math.max(0, hp)}</strong><span class="stat-max"> / ${state.maxHp}</span></span>
      </div>
      <div class="ap-display">
        <span class="ap-icon">⚡</span>
        <span class="ap-value">${ap}</span>
        <span class="ap-unit">AP</span>
      </div>
    </div>`;
}

function gridHtml(
  state: TState,
  reachable: TPos[],
  pending: TPos | null,
  hoverSkillId: string | null,
): string {
  const reachSet = new Set(reachable.map(p => `${p.x},${p.y}`));
  const posA = state.positions.A;
  const posB = state.positions.B;

  // Attackable cell (opponent pos) if skill hovered and in range
  let attackable = false;
  if (hoverSkillId) {
    const sk = TSKILLS.find(s => s.id === hoverSkillId);
    if (sk && sk.effect !== "block") {
      const actor = state.currentActor;
      const opp: TPlayer = actor === "A" ? "B" : "A";
      const d = tdist(state.positions[actor], state.positions[opp]);
      attackable = d >= sk.minRange && d <= sk.maxRange;
    }
  }
  const oppPos = state.positions[state.currentActor === "A" ? "B" : "A"];

  let html = '<div class="tac-grid">';
  for (let y = 0; y <= 4; y++) {
    for (let x = 0; x <= 4; x++) {
      const key = `${x},${y}`;
      const terrain = TMAP[key] ?? "normal";

      const isA = x === posA.x && y === posA.y;
      const isB = x === posB.x && y === posB.y;
      const isPending = pending && pending.x === x && pending.y === y;
      const isReach = reachSet.has(key);
      const isAttackable = attackable && x === oppPos.x && y === oppPos.y;

      let cls = "tac-cell";
      if (terrain !== "normal") cls += ` tac-${terrain}`;
      if (isPending)    cls += " tac-pending";
      else if (isAttackable) cls += " tac-attackable";
      else if (isReach) cls += " tac-reachable";

      const clickable = isReach || isAttackable;
      const label = TERRAIN_LABEL[terrain as keyof typeof TERRAIN_LABEL] || "";

      const playerIcon = isA ? `<span class="tac-p tac-p-a">A</span>` :
                         isB ? `<span class="tac-p tac-p-b">B</span>` : "";
      const terrainIcon = !isA && !isB && label ? `<span class="tac-terrain-icon">${label}</span>` : label ? `<span class="tac-terrain-icon tac-terrain-under">${label}</span>` : "";

      html += `<div class="${cls}" data-x="${x}" data-y="${y}" ${clickable ? 'data-clickable="1"' : ""}>
        ${playerIcon}${terrainIcon}
      </div>`;
    }
  }
  html += "</div>";
  return html;
}

export function mountTactBoard(app: HTMLElement, h: TactBoardHandlers): void {
  const state = h.getState();
  const names = h.playerNames;
  const over = state.phase === "game_over";
  const actor = state.currentActor;
  const myTurn = !over && (h.playerRole == null || h.playerRole === actor) && state.grandRoundActive;

  const reachable = myTurn ? getReachable(state) : [];
  const usableSkills = TSKILLS.filter(s => myTurn && skillUsable(state, s.id));
  const usableIds = new Set(usableSkills.map(s => s.id));

  const phaseHtml = over
    ? `<div class="result-banner">${state.winner ? `🏆 ${names[state.winner]} 获胜！` : "⚖️ 平局"}</div>`
    : !state.grandRoundActive ? `<div class="phase-info">等待下一大会合…</div>` : "";

  const waitMsg = !over && !myTurn && h.playerRole != null
    ? `<div class="waiting">等待对方行动…</div>` : "";

  // Move preview panel
  const previewHtml = h.pendingMove && myTurn && !state.hasAttackedThisTurn ? (() => {
    const steps = tdist(state.positions[actor], h.pendingMove!);
    return `
      <div class="tac-preview-panel">
        <span>移动到 (${h.pendingMove.x}, ${h.pendingMove.y}) — 消耗 <strong>${steps} AP</strong></span>
        <div class="tac-preview-btns">
          <button class="btn-tac-confirm" id="tac-confirm-move">✅ 确认移动</button>
          <button class="btn-tac-cancel"  id="tac-cancel-move">❌ 不移动</button>
        </div>
      </div>`;
  })() : "";

  const skillsHtml = TSKILLS.map(s => {
    const usable = usableIds.has(s.id);
    const rangeLabel = s.effect === "block" ? "自身"
      : s.minRange === s.maxRange ? `${s.minRange}格`
      : `${s.minRange}-${s.maxRange}格`;
    const dmgLabel = s.effect === "block" ? "格挡 8"
      : s.snipeBonus ? `🎲d6+${s.damageFlat}+距离×3`
      : `🎲d6+${s.damageFlat}`;
    return `
      <button class="btn-skill ${usable ? "" : "disabled"}" data-skill="${s.id}" ${usable ? "" : "disabled"}
        title="${s.name} · 射程 ${rangeLabel}">
        <span class="skill-name">${s.name}</span>
        <span class="skill-dmg">${dmgLabel}</span>
        <span class="skill-cost">⚡${s.cost} AP · ${rangeLabel}</span>
      </button>`;
  }).join("");

  app.innerHTML = `
    <div class="top-bar">
      <a class="btn-home" href="/">← 首页</a>
      <h1>🗺️ 王哲游戏 <span class="mode-label">${h.modeLabel}</span></h1>
    </div>
    <div class="round-info">第 <strong>${state.majorRound}</strong> 大会合</div>
    ${phaseHtml}
    <div class="players-row">
      ${playerCardHtml("A", state, names.A)}
      <div class="vs">VS</div>
      ${playerCardHtml("B", state, names.B)}
    </div>
    ${waitMsg}
    ${gridHtml(state, reachable, h.pendingMove, null)}
    ${previewHtml}
    <div class="panel">
      <div class="panel-title">行动</div>
      <div class="actions">${skillsHtml}</div>
      <button class="btn-pass" ${!myTurn ? "disabled" : ""} id="tac-pass">跳过 (Pass)</button>
      ${h.onNewGame ? `<button class="btn-new" id="tac-new">🔄 新开一局</button>` : ""}
    </div>
  `;

  // 移动确认按钮
  app.querySelector("#tac-confirm-move")?.addEventListener("click", () => h.onConfirmMove());
  app.querySelector("#tac-cancel-move")?.addEventListener("click",  () => h.onCancelMove());

  // 格子点击
  app.querySelectorAll<HTMLElement>(".tac-cell[data-clickable]").forEach(cell => {
    cell.addEventListener("click", () => {
      const x = parseInt(cell.dataset.x!);
      const y = parseInt(cell.dataset.y!);
      h.onCellClick({ x, y });
    });
  });

  // 技能按钮
  app.querySelectorAll<HTMLButtonElement>("[data-skill]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!usableIds.has(btn.dataset.skill!)) return;
      h.onSkill(btn.dataset.skill!);
    });
  });

  app.querySelector("#tac-pass")?.addEventListener("click", () => { if (myTurn) h.onPass(); });
  app.querySelector("#tac-new")?.addEventListener("click",  () => h.onNewGame?.());
}

/** 高亮对手格子，等待玩家点击 */
export function waitForCellTarget(app: HTMLElement, pos: TPos): Promise<void> {
  return new Promise<void>(resolve => {
    const cell = app.querySelector<HTMLElement>(`[data-x="${pos.x}"][data-y="${pos.y}"]`);
    if (!cell) { resolve(); return; }
    cell.classList.add("tac-target-cell");
    const hint = document.createElement("div");
    hint.className = "target-hint";
    hint.textContent = "⚔️";
    cell.appendChild(hint);
    cell.addEventListener("click", () => {
      cell.classList.remove("tac-target-cell");
      hint.remove();
      resolve();
    }, { once: true });
  });
}
