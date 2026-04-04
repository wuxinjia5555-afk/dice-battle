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

// ── 工具 ──────────────────────────────────────────────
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
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });
}
function jsonRes(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders() });
  res.end(JSON.stringify(body));
}

// ── 昵称注册表 ────────────────────────────────────────
const nicknameToUuid = new Map<string, string>();
const uuidToNickname = new Map<string, string>();

// ── 全局聊天 ──────────────────────────────────────────
const CHAT_MAX = 20;
const RATE_MS = 1000; // 每人最少间隔

type ChatMsg = { nickname: string; text: string; time: string };
const chatHistory: ChatMsg[] = [];
const chatClients = new Map<WebSocket, string>(); // ws → nickname
const lastSent = new Map<string, number>();        // nickname → timestamp

function nowTime() {
  return new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}
function onlineList() {
  return [...new Set(chatClients.values())];
}
function broadcastChat(payload: object) {
  const s = JSON.stringify(payload);
  for (const ws of chatClients.keys()) {
    if (ws.readyState === 1) ws.send(s);
  }
}
function handleChatConnection(ws: WebSocket, req: IncomingMessage) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const nickname = decodeURIComponent(url.searchParams.get("nickname") ?? "匿名");
  chatClients.set(ws, nickname);

  // 发送历史 + 当前在线
  ws.send(JSON.stringify({ type: "chat_init", messages: chatHistory, online: onlineList() }));
  // 广播在线列表更新
  broadcastChat({ type: "chat_online", online: onlineList() });

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { type: string; text?: string };
      if (msg.type !== "chat_send" || !msg.text) return;
      const text = String(msg.text).trim().slice(0, 100);
      if (!text) return;
      // 频率限制
      const now = Date.now();
      if ((lastSent.get(nickname) ?? 0) + RATE_MS > now) return;
      lastSent.set(nickname, now);

      const entry: ChatMsg = { nickname, text, time: nowTime() };
      chatHistory.push(entry);
      if (chatHistory.length > CHAT_MAX) chatHistory.shift();
      broadcastChat({ type: "chat_message", ...entry });
    } catch { /* ignore */ }
  });

  ws.on("close", () => {
    chatClients.delete(ws);
    broadcastChat({ type: "chat_online", online: onlineList() });
  });
}

// ── 游戏房间 ──────────────────────────────────────────
type GameClient = { ws: WebSocket; role: "A" | "B" | null; nickname: string };
const gameClients: GameClient[] = [];
let state: GameState = createGame({ maxHp: 120, maxMajorRounds: 10 });
const rng = makeRng();
const skills = DEFAULT_SKILLS;

function nicknames() {
  return {
    A: gameClients.find((c) => c.role === "A")?.nickname ?? "玩家A",
    B: gameClients.find((c) => c.role === "B")?.nickname ?? "玩家B",
  };
}
function broadcast() {
  const payload = JSON.stringify({
    type: "state_update",
    state,
    rolls: state.rollLog.slice(-32),
    nicknames: nicknames(),
  });
  for (const c of gameClients) {
    if (c.ws.readyState === 1) c.ws.send(payload);
  }
}
function sendState(ws: WebSocket) {
  ws.send(JSON.stringify({ type: "state_update", state, rolls: state.rollLog.slice(-32), nicknames: nicknames() }));
}

type ClientMessage =
  | { type: "join_room" | "sync_request" }
  | { type: "action"; action: GameAction; seq: number };

function handleGameConnection(ws: WebSocket, req: IncomingMessage) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const nickname = decodeURIComponent(url.searchParams.get("nickname") ?? "匿名");
  const client: GameClient = { ws, role: null, nickname };

  if (gameClients.length >= 2) {
    ws.send(JSON.stringify({ type: "error", message: "房间已满（1v1）" }));
    ws.close();
    return;
  }
  client.role = gameClients.length === 0 ? "A" : "B";
  gameClients.push(client);
  ws.send(JSON.stringify({ type: "hello", role: client.role, nickname: client.nickname }));

  if (gameClients.length === 2) {
    state = createGame({ maxHp: 120, maxMajorRounds: 10 });
    state = beginMatch(state, rng, skills);
    broadcast();
  } else {
    sendState(ws);
  }

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as ClientMessage;
      if (msg.type === "sync_request" || msg.type === "join_room") { sendState(ws); return; }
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
    const i = gameClients.indexOf(client);
    if (i >= 0) gameClients.splice(i, 1);
  });
}

// ── HTTP 服务 ─────────────────────────────────────────
const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.pathname;

  if (req.method === "OPTIONS") { res.writeHead(204, corsHeaders()); res.end(); return; }

  if (path === "/" || path === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain", ...corsHeaders() });
    res.end("dice-battle ok");
    return;
  }

  if (path === "/nickname/check" && req.method === "GET") {
    const name = url.searchParams.get("name") ?? "";
    jsonRes(res, 200, { available: !nicknameToUuid.has(name) });
    return;
  }

  if (path === "/nickname/register" && req.method === "POST") {
    try {
      const body = JSON.parse(await readBody(req)) as { nickname?: string; uuid?: string };
      const { nickname, uuid } = body;
      if (!nickname || !uuid || !nickname.trim()) { jsonRes(res, 400, { error: "昵称和 uuid 不能为空" }); return; }
      const trimmed = nickname.trim();
      if (trimmed.length > 12) { jsonRes(res, 400, { error: "昵称不能超过 12 个字符" }); return; }
      const existing = nicknameToUuid.get(trimmed);
      if (existing && existing !== uuid) { jsonRes(res, 409, { error: "昵称已被使用" }); return; }
      const old = uuidToNickname.get(uuid);
      if (old && old !== trimmed) nicknameToUuid.delete(old);
      nicknameToUuid.set(trimmed, uuid);
      uuidToNickname.set(uuid, trimmed);
      jsonRes(res, 200, { ok: true, nickname: trimmed });
    } catch { jsonRes(res, 400, { error: "请求格式错误" }); }
    return;
  }

  res.writeHead(404, corsHeaders()); res.end();
});

// ── WebSocket 路由 ────────────────────────────────────
const wss = new WebSocketServer({ server: httpServer });
wss.on("connection", (ws, req) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/chat") {
    handleChatConnection(ws, req);
  } else {
    handleGameConnection(ws, req);
  }
});

httpServer.listen(PORT, () => {
  console.log(`dice-battle http+ws on :${PORT}`);
});
