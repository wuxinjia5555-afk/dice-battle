import type { GameState, GameAction, RollEvent } from "@dice-battle/engine";
import type { Profile } from "./profile.js";
import { mountBoard } from "./ui.js";
import { showDiceRoll } from "./dice.js";

const wsUrl = import.meta.env.VITE_WS_URL ?? "ws://localhost:8787";

let state: GameState | null = null;
let role: "A" | "B" | null = null;
let ws: WebSocket | null = null;
let lastSeenSeq = -1;
let nicknames: { A: string; B: string } = { A: "玩家A", B: "玩家B" };
let serverRoomId: string | null = null;

function sendAction(action: GameAction) {
  if (!ws || ws.readyState !== WebSocket.OPEN || !state) return;
  const seq = state.actionSeq + 1;
  ws.send(JSON.stringify({ type: "action", action, seq }));
}

async function playRolls(app: HTMLElement, rolls: RollEvent[]): Promise<void> {
  for (const r of rolls) {
    const name = r.player === "A" ? nicknames.A : nicknames.B;
    if (r.kind === "skill_roll") {
      await showDiceRoll(app, [r.skillRoll], `${name} 攻击骰`, 2000);
    } else if (r.kind === "ap_roll") {
      await showDiceRoll(app, r.dice, `${name} 行动力 · 第 ${r.majorRound} 会合`, 3000);
    }
  }
}

function renderInvite(app: HTMLElement, roomId: string) {
  const inviteUrl = `${location.origin}${location.pathname}?mode=online&room=${roomId}`;
  app.innerHTML = `
    <div class="top-bar">
      <a class="btn-home" href="/">← 首页</a>
      <h1>🌐 联机 PvP</h1>
    </div>
    <div class="panel invite-panel">
      <div class="panel-title">等待对手加入</div>
      <p class="invite-hint">将以下邀请码或链接发给朋友：</p>
      <div class="invite-code">${roomId}</div>
      <div class="invite-link-row">
        <input class="invite-link-input" readonly value="${inviteUrl}" />
        <button class="btn-copy-link" id="btn-copy">复制链接</button>
      </div>
      <p class="invite-status">⏳ 等待对手连接…</p>
    </div>
  `;
  app.querySelector<HTMLButtonElement>("#btn-copy")!.addEventListener("click", () => {
    void navigator.clipboard.writeText(inviteUrl).then(() => {
      const btn = app.querySelector<HTMLButtonElement>("#btn-copy")!;
      if (!btn) return;
      btn.textContent = "✓ 已复制";
      setTimeout(() => { btn.textContent = "复制链接"; }, 2000);
    });
  });
}

export function initOnline(profile?: Profile, roomId?: string) {
  // 重置模块级状态（支持同一页面多次调用）
  state = null;
  role = null;
  ws = null;
  lastSeenSeq = -1;
  nicknames = { A: "玩家A", B: "玩家B" };
  serverRoomId = null;

  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `<p class="panel">正在连接…</p>`;

  const nick = profile?.nickname ?? "匿名";
  const params = new URLSearchParams({ nickname: nick });
  if (roomId) params.set("room", roomId);
  const connectUrl = `${wsUrl}?${params.toString()}`;

  ws = new WebSocket(connectUrl);

  ws.addEventListener("open", () => {
    ws?.send(JSON.stringify({ type: "sync_request" }));
  });

  ws.addEventListener("message", (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as
        | { type: "hello"; role: "A" | "B"; nickname: string; roomId?: string }
        | { type: "state_update"; state: GameState; rolls: RollEvent[]; nicknames: { A: string; B: string } }
        | { type: "error"; message: string }
        | { type: "opponent_left"; message: string };

      if (msg.type === "hello") {
        role = msg.role;
        serverRoomId = msg.roomId ?? null;
        render();
      }

      if (msg.type === "state_update") {
        nicknames = msg.nicknames;
        const prevSeq = lastSeenSeq;
        const newRolls = msg.rolls.filter((_, i) =>
          prevSeq === -1 ? false : i >= msg.rolls.length - (msg.state.actionSeq - prevSeq),
        );
        lastSeenSeq = msg.state.actionSeq;
        state = msg.state;

        if (newRolls.length > 0) {
          render();
          void playRolls(app, newRolls).then(() => render());
        } else {
          render();
        }
      }

      if (msg.type === "opponent_left") {
        app.innerHTML = `
          <div class="panel" style="text-align:center;padding:2rem">
            <p style="font-size:1.1rem;color:#f87171;margin-bottom:1rem">😔 对手已离开房间</p>
            <a class="btn-home" href="/?mode=rooms" style="display:inline-block;margin-top:0.5rem">返回大厅</a>
          </div>
        `;
      }

      if (msg.type === "error") {
        app.innerHTML = `
          <div class="panel" style="text-align:center;padding:2rem">
            <p style="font-size:1rem;color:#f87171;margin-bottom:1rem">❌ ${msg.message}</p>
            <a class="btn-home" href="/?mode=rooms" style="display:inline-block">返回大厅</a>
          </div>
        `;
      }
    } catch { /* ignore */ }
  });

  ws.addEventListener("close", () => {
    // 只在游戏进行时才提示断线（非正常关闭）
    if (state && state.phase === "playing") {
      app.innerHTML = `<p class="panel" style="text-align:center">连接已断开。<a href="/">返回首页</a></p>`;
    }
  });

  function render(opts?: { animHit?: "A" | "B" }) {
    if (!state || !role) {
      // 等待对手加入：role=A 时显示邀请码
      if (role === "A" && serverRoomId) {
        renderInvite(app, serverRoomId);
      } else if (!role) {
        app.innerHTML = `<p class="panel">正在连接…</p>`;
      } else {
        app.innerHTML = `<p class="panel waiting">等待房主开始…</p>`;
      }
      return;
    }
    mountBoard(app, {
      modeLabel: `联机 PvP（你是 ${nicknames[role]}）`,
      playerRole: role,
      playerNames: nicknames,
      animHit: opts?.animHit,
      getState: () => state!,
      onPass: () => sendAction({ type: "pass" }),
      onSkill: (id) => sendAction({ type: "use_skill", skillId: id }),
    });
  }
}
