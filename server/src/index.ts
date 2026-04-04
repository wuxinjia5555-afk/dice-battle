import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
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

// ── 昵称注册表（内存，重启清空） ──
const nicknameToUuid = new Map<string, string>(); // nickname → uuid
const uuidToNickname = new Map<string, string>(); // uuid → nickname

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
  });
}

function jsonRes(res: ServerResponse, status: number, body: object) {
  const json = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders() });
  res.end(json);
}

// ── WebSocket 房间 ──
type Client = { ws: WebSocket; role: "A" | "B" | null; nickname: string };

const clients: Client[] = [];
let state: GameState = createGame({ maxHp: 120, maxMajorRounds: 10 });
const rng = makeRng();
const skills = DEFAULT_SKILLS;

function broadcast() {
  const payload = JSON.stringify({
    type: "state_update",
    state,
    rolls: state.rollLog.slice(-32),
    nicknames: {
      A: clients.find((c) => c.role === "A")?.nickname ?? "玩家A",
      B: clients.find((c) => c.role === "B")?.nickname ?? "玩家B",
    },
  });
  for (const c of clients) {
    if (c.ws.readyState === 1) c.ws.send(payload);
  }
}

function sendRole(c: Client) {
  if (c.role) {
    c.ws.send(JSON.stringify({ type: "hello", role: c.role, nickname: c.nickname }));
  }
}

function sendState(ws: WebSocket) {
  ws.send(
    JSON.stringify({
      type: "state_update",
      state,
      rolls: state.rollLog.slice(-32),
      nicknames: {
        A: clients.find((c) => c.role === "A")?.nickname ?? "玩家A",
        B: clients.find((c) => c.role === "B")?.nickname ?? "玩家B",
      },
    }),
  );
}

type ClientMessage =
  | { type: "join_room"; nickname?: string }
  | { type: "sync_request" }
  | { type: "action"; action: GameAction; seq: number };

const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost`);
  const path = url.pathname;

  // CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  if (path === "/" || path === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", ...corsHeaders() });
    res.end("dice-battle ok");
    return;
  }

  // GET /nickname/check?name=xxx
  if (path === "/nickname/check" && req.method === "GET") {
    const name = url.searchParams.get("name") ?? "";
    const taken = nicknameToUuid.has(name);
    jsonRes(res, 200, { available: !taken });
    return;
  }

  // POST /nickname/register  { nickname, uuid }
  if (path === "/nickname/register" && req.method === "POST") {
    try {
      const body = JSON.parse(await readBody(req)) as { nickname?: string; uuid?: string };
      const { nickname, uuid } = body;
      if (!nickname || !uuid || nickname.trim().length === 0) {
        jsonRes(res, 400, { error: "昵称和 uuid 不能为空" });
        return;
      }
      const trimmed = nickname.trim();
      if (trimmed.length > 12) {
        jsonRes(res, 400, { error: "昵称不能超过 12 个字符" });
        return;
      }
      const existingUuid = nicknameToUuid.get(trimmed);
      if (existingUuid && existingUuid !== uuid) {
        jsonRes(res, 409, { error: "昵称已被使用" });
        return;
      }
      // 释放旧昵称
      const oldNickname = uuidToNickname.get(uuid);
      if (oldNickname && oldNickname !== trimmed) {
        nicknameToUuid.delete(oldNickname);
      }
      nicknameToUuid.set(trimmed, uuid);
      uuidToNickname.set(uuid, trimmed);
      jsonRes(res, 200, { ok: true, nickname: trimmed });
    } catch {
      jsonRes(res, 400, { error: "请求格式错误" });
    }
    return;
  }

  res.writeHead(404, corsHeaders());
  res.end();
});

const wss = new WebSocketServer({ server: httpServer });

httpServer.listen(PORT, () => {
  console.log(`dice-battle http+ws http://localhost:${PORT}`);
});

wss.on("connection", (ws, req) => {
  const url = new URL(req.url ?? "/", `http://localhost`);
  const nickname = url.searchParams.get("nickname") ?? "匿名";
  const client: Client = { ws, role: null, nickname };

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
        if (msg.seq === state.actionSeq) { sendState(ws); return; }
        ws.send(JSON.stringify({ type: "error", message: `actionSeq 期望 ${expect}，收到 ${msg.seq}` }));
        return;
      }

      applyAction(state, msg.action, rng, skills);
      broadcast();
    } catch { /* ignore */ }
  });

  ws.on("close", () => {
    const i = clients.indexOf(client);
    if (i >= 0) clients.splice(i, 1);
  });
});
