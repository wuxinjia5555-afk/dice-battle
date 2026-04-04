import type { GameState, GameAction } from "@dice-battle/engine";
import { mountBoard } from "./ui.js";

const wsUrl = import.meta.env.VITE_WS_URL ?? "ws://localhost:8787";

let state: GameState | null = null;
let role: "A" | "B" | null = null;
let ws: WebSocket | null = null;

function sendAction(action: GameAction) {
  if (!ws || ws.readyState !== WebSocket.OPEN || !state) return;
  const seq = state.actionSeq + 1;
  ws.send(JSON.stringify({ type: "action", action, seq }));
}

export function initOnline() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `<p>正在连接 ${wsUrl} …</p>`;

  ws = new WebSocket(wsUrl);

  ws.addEventListener("open", () => {
    ws?.send(JSON.stringify({ type: "sync_request" }));
  });

  ws.addEventListener("message", (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as
        | { type: "hello"; role: "A" | "B" }
        | { type: "state_update"; state: GameState }
        | { type: "error"; message: string };
      if (msg.type === "hello") {
        role = msg.role;
      }
      if (msg.type === "state_update") {
        state = msg.state;
      }
      if (msg.type === "hello" || msg.type === "state_update") {
        render();
      }
      if (msg.type === "error") {
        console.warn(msg.message);
      }
    } catch {
      /* ignore */
    }
  });

  ws.addEventListener("close", () => {
    app.innerHTML = `<p class="panel">连接已断开。请启动 server 后刷新。</p>`;
  });

  function render() {
    if (!state) {
      app.innerHTML = `<p class="panel">等待 state_update…</p>`;
      return;
    }
    if (!role) {
      app.innerHTML = `<p class="panel">等待分配角色（hello）…</p>`;
      return;
    }
    mountBoard(app, {
      modeLabel: `联机 PvP（你是 ${role}）`,
      playerRole: role,
      getState: () => state!,
      onPass: () => sendAction({ type: "pass" }),
      onSkill: (id) => sendAction({ type: "use_skill", skillId: id }),
    });
  }
}
