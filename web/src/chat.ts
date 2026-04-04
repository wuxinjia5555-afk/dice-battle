import type { Profile } from "./profile.js";

const wsUrl = import.meta.env.VITE_WS_URL ?? "ws://localhost:8787";

type ChatMsg = { nickname: string; text: string; time: string };
type ServerMsg =
  | { type: "chat_init"; messages: ChatMsg[]; online: string[] }
  | { type: "chat_message"; nickname: string; text: string; time: string }
  | { type: "chat_online"; online: string[] };

export function initChat(container: HTMLElement, profile: Profile) {
  const nickname = profile.nickname;
  const connectUrl = `${wsUrl}/chat?nickname=${encodeURIComponent(nickname)}`;
  let ws: WebSocket | null = null;
  let onlineList: string[] = [];
  let popupOpen = false;

  container.innerHTML = `
    <div class="chat-box">
      <div class="chat-header">
        <span class="chat-title">💬 全服聊天</span>
        <span class="chat-online" id="chat-online" title="点击查看在线玩家">在线：0</span>
      </div>
      <div class="chat-online-popup hidden" id="chat-online-popup"></div>
      <div class="chat-messages" id="chat-messages"></div>
      <div class="chat-input-row">
        <input
          id="chat-input"
          class="chat-input"
          type="text"
          maxlength="100"
          placeholder="说点什么…"
          autocomplete="off"
        />
        <button id="chat-send" class="chat-send">发送</button>
      </div>
    </div>
  `;

  const messagesEl = container.querySelector<HTMLElement>("#chat-messages")!;
  const inputEl = container.querySelector<HTMLInputElement>("#chat-input")!;
  const sendBtn = container.querySelector<HTMLButtonElement>("#chat-send")!;
  const onlineEl = container.querySelector<HTMLElement>("#chat-online")!;
  const popupEl = container.querySelector<HTMLElement>("#chat-online-popup")!;

  function escHtml(s: string) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function updateOnline(list: string[]) {
    onlineList = list;
    onlineEl.textContent = `在线：${list.length} 👥`;
    if (popupOpen) renderPopup();
  }

  function renderPopup() {
    if (onlineList.length === 0) {
      popupEl.innerHTML = `<span class="chat-popup-empty">暂无在线玩家</span>`;
    } else {
      popupEl.innerHTML = onlineList
        .map((n) => {
          const isSelf = n === nickname;
          return `<span class="chat-popup-nick${isSelf ? " chat-popup-self" : ""}">${escHtml(n)}${isSelf ? " (我)" : ""}</span>`;
        })
        .join("");
    }
  }

  function togglePopup() {
    popupOpen = !popupOpen;
    if (popupOpen) {
      renderPopup();
      popupEl.classList.remove("hidden");
      onlineEl.classList.add("chat-online-active");
    } else {
      popupEl.classList.add("hidden");
      onlineEl.classList.remove("chat-online-active");
    }
  }

  onlineEl.addEventListener("click", togglePopup);

  // Close popup when clicking outside
  document.addEventListener("click", (e) => {
    if (popupOpen && !container.contains(e.target as Node)) {
      popupOpen = false;
      popupEl.classList.add("hidden");
      onlineEl.classList.remove("chat-online-active");
    }
  });

  function appendMsg(msg: ChatMsg, highlight = false) {
    const div = document.createElement("div");
    div.className = "chat-msg" + (highlight ? " chat-msg-new" : "");
    const isSelf = msg.nickname === nickname;
    div.innerHTML = `<span class="chat-time">${msg.time}</span> <span class="chat-nick${isSelf ? " chat-nick-self" : ""}">${escHtml(msg.nickname)}</span><span class="chat-sep">：</span>${escHtml(msg.text)}`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function connect() {
    ws = new WebSocket(connectUrl);

    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMsg;
        if (msg.type === "chat_init") {
          messagesEl.innerHTML = "";
          for (const m of msg.messages) appendMsg(m);
          updateOnline(msg.online);
        } else if (msg.type === "chat_message") {
          appendMsg({ nickname: msg.nickname, text: msg.text, time: msg.time }, true);
        } else if (msg.type === "chat_online") {
          updateOnline(msg.online);
        }
      } catch { /* ignore */ }
    });

    ws.addEventListener("close", () => {
      setTimeout(connect, 3000);
    });
  }

  function sendMsg() {
    const text = inputEl.value.trim();
    if (!text || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "chat_send", text }));
    inputEl.value = "";
  }

  sendBtn.addEventListener("click", sendMsg);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMsg();
  });

  connect();
}
