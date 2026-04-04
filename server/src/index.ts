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
const RATE_MS = 1000;

type ChatMsg = { nickname: string; text: string; time: string };
const chatHistory: ChatMsg[] = [];
const chatClients = new Map<WebSocket, string>();
const lastSent = new Map<string, number>();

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

  ws.send(JSON.stringify({ type: "chat_init", messages: chatHistory, online: onlineList() }));
  broadcastChat({ type: "chat_online", online: onlineList() });

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { type: string; text?: string };
      if (msg.type !== "chat_send" || !msg.text) return;
      const text = String(msg.text).trim().slice(0, 100);
      if (!text) return;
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
type GameClient = { ws: WebSocket; role: "A" | "B"; nickname: string };

type Room = {
  id: string;
  clients: GameClient[];
  state: GameState;
  rng: ReturnType<typeof makeRng>;
  createdAt: number;
};

const rooms = new Map<string, Room>();
const skills = DEFAULT_SKILLS;

// 生成不重复的4位房间码（无歧义字符）
function makeRoomId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id: string;
  do {
    id = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (rooms.has(id));
  return id;
}

function newRoom(): Room {
  const room: Room = {
    id: makeRoomId(),
    clients: [],
    state: createGame({ maxHp: 120, maxMajorRounds: 10 }),
    rng: makeRng(),
    createdAt: Date.now(),
  };
  rooms.set(room.id, room);
  return room;
}

// 定期清理：无人且超30分钟的空房间
setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [id, room] of rooms) {
    if (room.clients.length === 0 && room.createdAt < cutoff) rooms.delete(id);
  }
}, 5 * 60 * 1000);

function roomNicknames(room: Room) {
  return {
    A: room.clients.find((c) => c.role === "A")?.nickname ?? "玩家A",
    B: room.clients.find((c) => c.role === "B")?.nickname ?? "玩家B",
  };
}
function broadcastRoom(room: Room) {
  const payload = JSON.stringify({
    type: "state_update",
    state: room.state,
    rolls: room.state.rollLog.slice(-32),
    nicknames: roomNicknames(room),
  });
  for (const c of room.clients) {
    if (c.ws.readyState === 1) c.ws.send(payload);
  }
}
function sendRoomState(ws: WebSocket, room: Room) {
  ws.send(JSON.stringify({
    type: "state_update",
    state: room.state,
    rolls: room.state.rollLog.slice(-32),
    nicknames: roomNicknames(room),
  }));
}

type ClientMessage =
  | { type: "join_room" | "sync_request" }
  | { type: "action"; action: GameAction; seq: number };

function handleGameConnection(ws: WebSocket, req: IncomingMessage) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const nickname = decodeURIComponent(url.searchParams.get("nickname") ?? "匿名");
  const requestedId = url.searchParams.get("room");

  let room: Room;

  if (requestedId) {
    const existing = rooms.get(requestedId.toUpperCase());
    if (!existing) {
      ws.send(JSON.stringify({ type: "error", message: "房间不存在，请检查邀请码" }));
      ws.close();
      return;
    }
    if (existing.clients.length >= 2) {
      ws.send(JSON.stringify({ type: "error", message: "房间已满（1v1）" }));
      ws.close();
      return;
    }
    room = existing;
  } else {
    room = newRoom();
  }

  const role: "A" | "B" = room.clients.length === 0 ? "A" : "B";
  const client: GameClient = { ws, role, nickname };
  room.clients.push(client);

  // hello 包含 roomId，方便创建者展示邀请码
  ws.send(JSON.stringify({ type: "hello", role, nickname, roomId: room.id }));

  if (room.clients.length === 2) {
    room.state = createGame({ maxHp: 120, maxMajorRounds: 10 });
    room.state = beginMatch(room.state, room.rng, skills);
    broadcastRoom(room);
  } else {
    sendRoomState(ws, room);
  }

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as ClientMessage;
      if (msg.type === "sync_request" || msg.type === "join_room") { sendRoomState(ws, room); return; }
      if (msg.type !== "action" || !msg.action) return;
      if (room.state.phase !== "playing" || !room.state.grandRoundActive) return;
      if (room.state.currentActor !== role) return;
      const expect = room.state.actionSeq + 1;
      if (msg.seq !== expect) {
        if (msg.seq === room.state.actionSeq) { sendRoomState(ws, room); return; }
        ws.send(JSON.stringify({ type: "error", message: `actionSeq 期望 ${expect}，收到 ${msg.seq}` }));
        return;
      }
      applyAction(room.state, msg.action, room.rng, skills);
      broadcastRoom(room);
    } catch { /* ignore */ }
  });

  ws.on("close", () => {
    room.clients = room.clients.filter((c) => c !== client);
    if (room.clients.length === 0) {
      rooms.delete(room.id);
    } else {
      // 通知对手
      const other = room.clients[0];
      if (other.ws.readyState === 1) {
        other.ws.send(JSON.stringify({ type: "opponent_left", message: "对手已离开房间" }));
      }
    }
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

  // 房间列表（仅返回等待中的房间）
  if (path === "/rooms" && req.method === "GET") {
    const list = [...rooms.values()]
      .filter((r) => r.clients.length === 1)
      .map((r) => ({
        id: r.id,
        host: r.clients[0]?.nickname ?? "匿名",
        waiting: true,
      }))
      .sort((a, b) => 0); // 顺序已由 Map 插入顺序保证
    jsonRes(res, 200, { rooms: list });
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
