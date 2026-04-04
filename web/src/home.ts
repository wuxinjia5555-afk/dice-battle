export function initHome() {
  const app = document.querySelector<HTMLDivElement>("#app")!;

  app.innerHTML = `
    <div class="home">
      <div class="home-deco">
        <div class="dscene dscene-deco">
          <div class="dcube dcube-deco">
            <div class="dface dface-deco" style="transform:translateZ(40px)"><i style="grid-row:2;grid-column:2"></i></div>
            <div class="dface dface-deco" style="transform:rotateY(180deg) translateZ(40px)"><i style="grid-row:1;grid-column:3"></i><i style="grid-row:3;grid-column:1"></i><i style="grid-row:1;grid-column:1"></i><i style="grid-row:3;grid-column:3"></i><i style="grid-row:2;grid-column:2"></i><i style="grid-row:2;grid-column:1"></i><i style="grid-row:2;grid-column:3"></i></div>
            <div class="dface dface-deco" style="transform:rotateY(90deg) translateZ(40px)"><i style="grid-row:1;grid-column:3"></i><i style="grid-row:3;grid-column:1"></i></div>
            <div class="dface dface-deco" style="transform:rotateY(-90deg) translateZ(40px)"><i style="grid-row:1;grid-column:1"></i><i style="grid-row:1;grid-column:3"></i><i style="grid-row:2;grid-column:2"></i><i style="grid-row:3;grid-column:1"></i><i style="grid-row:3;grid-column:3"></i></div>
            <div class="dface dface-deco" style="transform:rotateX(90deg) translateZ(40px)"><i style="grid-row:1;grid-column:1"></i><i style="grid-row:1;grid-column:3"></i><i style="grid-row:3;grid-column:1"></i><i style="grid-row:3;grid-column:3"></i></div>
            <div class="dface dface-deco" style="transform:rotateX(-90deg) translateZ(40px)"><i style="grid-row:1;grid-column:3"></i><i style="grid-row:2;grid-column:2"></i><i style="grid-row:3;grid-column:1"></i></div>
          </div>
        </div>
      </div>

      <div class="home-hero">
        <h1 class="home-title">热座原型</h1>
        <p class="home-sub">掷骰分配行动力 · 施法决出胜负</p>
      </div>

      <div class="home-modes">
        <a class="mode-card" href="?mode=hotseat">
          <span class="mode-icon">🪑</span>
          <span class="mode-name">热座 1v1</span>
          <span class="mode-desc">两人共用一台设备</span>
        </a>
        <a class="mode-card" href="?mode=pve">
          <span class="mode-icon">🤖</span>
          <span class="mode-name">对战 AI</span>
          <span class="mode-desc">单人挑战电脑</span>
        </a>
        <a class="mode-card" href="?mode=online">
          <span class="mode-icon">🌐</span>
          <span class="mode-name">联机 PvP</span>
          <span class="mode-desc">与朋友在线对战</span>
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
    </div>
  `;
}
