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

export function initOnline(profile?: Profile) {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `<p>正在连接…</p>`;

  const nick = profile?.nickname ?? "匿名";
  const connectUrl = `${wsUrl}?nickname=${encodeURIComponent(nick)}`;
  ws = new WebSocket(connectUrl);

  ws.addEventListener("open", () => {
    ws?.send(JSON.stringify({ type: "sync_request" }));
  });

  ws.addEventListener("message", (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as
        | { type: "hello"; role: "A" | "B"; nickname: string }
        | { type: "state_update"; state: GameState; rolls: RollEvent[]; nicknames: { A: string; B: string } }
        | { type: "error"; message: string };

      if (msg.type === "hello") {
        role = msg.role;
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

      if (msg.type === "hello") render();
      if (msg.type === "error") console.warn(msg.message);
    } catch { /* ignore */ }
  });

  ws.addEventListener("close", () => {
    app.innerHTML = `<p class="panel">连接已断开。请刷新重试。</p>`;
  });

  function render(opts?: { animHit?: "A" | "B" }) {
    if (!state || !role) {
      app.innerHTML = `<p class="panel">等待对手加入…</p>`;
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
