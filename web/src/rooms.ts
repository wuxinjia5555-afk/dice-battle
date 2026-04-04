import type { Profile } from "./profile.js";

const wsUrl = import.meta.env.VITE_WS_URL ?? "ws://localhost:8787";
const httpBase = wsUrl.replace(/^wss?:\/\//, "https://").replace(/^ws:\/\//, "http://");

type RoomInfo = { id: string; host: string; waiting: boolean };

function escHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function initRooms(profile?: Profile) {
  const app = document.querySelector<HTMLDivElement>("#app")!;

  app.innerHTML = `
    <div class="top-bar">
      <a class="btn-home" href="/">← 首页</a>
      <h1>🌐 联机大厅</h1>
    </div>

    <div class="panel rooms-create-panel">
      <div class="panel-title">新建房间</div>
      <p class="rooms-hint">创建房间后会显示邀请码，将链接发给朋友即可开始 1v1 对战。</p>
      <button class="btn-create-room" id="btn-create">＋ 创建新房间</button>
    </div>

    <div class="panel">
      <div class="panel-title">
        加入房间
        <span id="rooms-refreshing" class="rooms-refreshing"></span>
      </div>
      <div class="rooms-join-row">
        <input
          id="room-code-input"
          class="room-code-input"
          type="text"
          maxlength="4"
          placeholder="输入4位邀请码…"
          autocomplete="off"
          spellcheck="false"
        />
        <button id="btn-join-code" class="btn-join-code" disabled>加入</button>
      </div>
      <div id="rooms-list" class="rooms-list">
        <p class="rooms-empty">加载中…</p>
      </div>
    </div>
  `;

  // 创建房间 → 无 room 参数，服务端自动创建新房间并在 hello 中返回 roomId
  app.querySelector<HTMLButtonElement>("#btn-create")!.addEventListener("click", () => {
    stopPolling();
    location.href = "?mode=online";
  });

  // 手动输入邀请码加入
  const codeInput = app.querySelector<HTMLInputElement>("#room-code-input")!;
  const joinBtn = app.querySelector<HTMLButtonElement>("#btn-join-code")!;

  codeInput.addEventListener("input", () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    joinBtn.disabled = codeInput.value.trim().length !== 4;
  });

  function joinByCode() {
    const code = codeInput.value.trim().toUpperCase();
    if (code.length === 4) {
      stopPolling();
      location.href = `?mode=online&room=${code}`;
    }
  }
  joinBtn.addEventListener("click", joinByCode);
  codeInput.addEventListener("keydown", (e) => { if (e.key === "Enter") joinByCode(); });

  // 房间列表轮询
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function renderRoomList(list: RoomInfo[]) {
    const el = app.querySelector<HTMLElement>("#rooms-list")!;
    if (list.length === 0) {
      el.innerHTML = `<p class="rooms-empty">暂无等待中的房间，快来创建第一个吧！</p>`;
      return;
    }
    el.innerHTML = list.map((r) => `
      <div class="room-row">
        <span class="room-row-host">👤 ${escHtml(r.host)}</span>
        <span class="room-row-id">${r.id}</span>
        <button class="btn-room-join" data-room="${r.id}">加入</button>
      </div>
    `).join("");

    el.querySelectorAll<HTMLButtonElement>(".btn-room-join").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopPolling();
        location.href = `?mode=online&room=${btn.dataset.room}`;
      });
    });
  }

  async function fetchRooms() {
    const indicator = app.querySelector<HTMLElement>("#rooms-refreshing");
    if (indicator) indicator.textContent = "刷新中…";
    try {
      const res = await fetch(`${httpBase}/rooms`);
      const data = (await res.json()) as { rooms: RoomInfo[] };
      renderRoomList(data.rooms);
      if (indicator) indicator.textContent = "";
    } catch {
      if (indicator) indicator.textContent = "（网络错误）";
    }
  }

  void fetchRooms();
  pollTimer = setInterval(() => void fetchRooms(), 5000);

  window.addEventListener("pagehide", stopPolling, { once: true });
}
