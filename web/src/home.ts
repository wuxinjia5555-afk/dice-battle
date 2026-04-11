const DOTS: Record<number, [number, number][]> = {
  1: [[2,2]],
  2: [[1,3],[3,1]],
  3: [[1,3],[2,2],[3,1]],
  4: [[1,1],[1,3],[3,1],[3,3]],
  5: [[1,1],[1,3],[2,2],[3,1],[3,3]],
  6: [[1,1],[1,3],[2,1],[2,3],[3,1],[3,3]],
};

const FACES = [
  { t: "translateZ(50px)",                v: 1 },
  { t: "rotateY(180deg) translateZ(50px)", v: 6 },
  { t: "rotateY(90deg) translateZ(50px)",  v: 2 },
  { t: "rotateY(-90deg) translateZ(50px)", v: 5 },
  { t: "rotateX(-90deg) translateZ(50px)", v: 4 },
  { t: "rotateX(90deg) translateZ(50px)",  v: 3 },
];

function faceHtml(v: number, t: string): string {
  const dots = DOTS[v].map(([r,c]) => `<i style="grid-row:${r};grid-column:${c}"></i>`).join("");
  return `<div class="dface-deco" style="transform:${t}">${dots}</div>`;
}

import type { Profile } from "./profile.js";
import { initChat } from "./chat.js";

export function initHome(profile?: Profile) {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  const facesHtml = FACES.map((f) => faceHtml(f.v, f.t)).join("");

  app.innerHTML = `
    <div class="home">
      <div class="home-deco">
        <div class="dscene dscene-deco">
          <div class="dcube dcube-deco">${facesHtml}</div>
        </div>
      </div>

      <div class="home-hero">
        <h1 class="home-title">王哲游戏</h1>
        <p class="home-sub">掷骰分配行动力 · 施法决出胜负</p>
        ${profile ? `<p class="home-user">👤 ${profile.nickname}</p>` : ""}
      </div>

      <div class="home-modes">
        <a class="mode-card" href="?mode=hotseat">
          <span class="mode-icon">🪑</span>
          <span class="mode-name">热座 1v1</span>
          <span class="mode-desc">两人共用一台设备</span>
        </a>
        <a class="mode-card" href="?mode=pve">
          <span class="mode-icon">🤖</span>
          <span class="mode-name">对战王哲</span>
          <span class="mode-desc">单人挑战王哲</span>
        </a>
        <a class="mode-card" href="?mode=rooms">
          <span class="mode-icon">🌐</span>
          <span class="mode-name">联机 PvP</span>
          <span class="mode-desc">与朋友在线对战</span>
        </a>
      </div>

      <div class="home-section-title">⚔️ 战棋模式（新）</div>
      <div class="home-modes">
        <a class="mode-card mode-card-new" href="?mode=tactical-pve">
          <span class="mode-icon">🗺️</span>
          <span class="mode-name">战棋 vs 王哲</span>
          <span class="mode-desc">5×5地图 · 走位对战</span>
        </a>
        <a class="mode-card mode-card-new" href="?mode=tactical-hotseat">
          <span class="mode-icon">🎮</span>
          <span class="mode-name">战棋热座</span>
          <span class="mode-desc">5×5地图 · 1v1</span>
        </a>
      </div>

      <details class="how-to">
        <summary>如何游玩 ▾</summary>
        <ul>
          <li>每大会合开始，双方各掷骰子获得 <strong>行动力（AP）</strong></li>
          <li>轮流行动：花费 AP 施放技能攻击对手，或选择跳过</li>
          <li>连续两次跳过，或双方 AP 不足时进入下一大会合</li>
          <li>对手 <strong>HP 归零</strong>，或会合数耗尽时决出胜负</li>
        </ul>
      </details>

      <div id="home-chat"></div>
    </div>
  `;

  if (profile) {
    const chatEl = app.querySelector<HTMLElement>("#home-chat")!;
    initChat(chatEl, profile);
  }
}
