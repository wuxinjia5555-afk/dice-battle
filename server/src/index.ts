import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import {
  createGame,
  beginMatch,
  applyAction,
  DEFAULT_SKILLS,
  makeRng,
} from "../../engine/dist/index.js";
import type { GameAction, GameState } from "../../engine/dist/index.js";

const PORT = Number(process.env.PORT) || 8787;

type Client = { ws: WebSocket; role: "A" | "B" | null };

const clients: Client[] = [];
let state: GameState = createGame({ maxHp: 120, maxMajorRounds: 10 });
const rng = makeRng();
const skills = DEFAULT_SKILLS;

function broadcast() {
  const payload = JSON.stringify({
    type: "state_update",
    state,
    rolls: state.rollLog.slice(-32),
  });
  for (const c of clients) {
    if (c.ws.readyState === 1) c.ws.send(payload);
  }
}

function sendRole(c: Client) {
  if (c.role) {
    c.ws.send(JSON.stringify({ type: "hello", role: c.role }));
  }
}

function sendState(ws: WebSocket) {
  ws.send(
    JSON.stringify({
      type: "state_update",
      state,
      rolls: state.rollLog.slice(-32),
    }),
  );
}

type ClientMessage =
  | { type: "join_room" }
  | { type: "sync_request" }
  | { type: "action"; action: GameAction; seq: number };

const httpServer = createServer((req, res) => {
  const path = req.url?.split("?")[0] ?? "/";
  if (path === "/" || path === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("dice-battle ok");
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server: httpServer });

httpServer.listen(PORT, () => {
  console.log(`dice-battle http+ws http://localhost:${PORT} (health: /health)`);
});

wss.on("connection", (ws) => {
  const client: Client = { ws, role: null };
  if (clients.length >= 2) {
    ws.send(JSON.stringify({ type: "error", message: "房间已满（1v1）" }));
    ws.close();
    return;
  }
  client.role = clients.length === 0 ? "A" : "B";
  clients.push(client);
  sendRole(client);

  if (clients.length === 2) {
    state = createGame({ maxHp: 120, maxMajorRounds: 10 });
    state = beginMatch(state, rng, skills);
    broadcast();
  } else {
    sendState(ws);
  }

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as ClientMessage;
      if (msg.type === "sync_request" || msg.type === "join_room") {
        sendState(ws);
        return;
      }
      if (msg.type !== "action" || !client.role || !msg.action) return;
      if (state.phase !== "playing" || !state.grandRoundActive) return;
      if (state.currentActor !== client.role) return;

      const expect = state.actionSeq + 1;
      if (msg.seq !== expect) {
        if (msg.seq === state.actionSeq) {
          sendState(ws);
          return;
        }
        ws.send(
          JSON.stringify({
            type: "error",
            message: `actionSeq 期望 ${expect}，收到 ${msg.seq}`,
          }),
        );
        return;
      }

      applyAction(state, msg.action, rng, skills);
      broadcast();
    } catch {
      /* ignore */
    }
  });

  ws.on("close", () => {
    const i = clients.indexOf(client);
    if (i >= 0) clients.splice(i, 1);
  });
});
