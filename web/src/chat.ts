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

  container.innerHTML = `
    <div class="chat-box">
      <div class="chat-header">
        <span class="chat-title">💬 全服聊天</span>
        <span class="chat-online" id="chat-online">在线：0</span>
      </div>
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

  function appendMsg(msg: ChatMsg, highlight = false) {
    const div = document.createElement("div");
    div.className = "chat-msg" + (highlight ? " chat-msg-new" : "");
    const isSelf = msg.nickname === nickname;
    div.innerHTML = `<span class="chat-time">${msg.time}</span> <span class="chat-nick${isSelf ? " chat-nick-self" : ""}">${escHtml(msg.nickname)}</span><span class="chat-sep">：</span>${escHtml(msg.text)}`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function escHtml(s: string) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function connect() {
    ws = new WebSocket(connectUrl);

    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMsg;
        if (msg.type === "chat_init") {
          messagesEl.innerHTML = "";
          for (const m of msg.messages) appendMsg(m);
          onlineEl.textContent = `在线：${msg.online.length}`;
        } else if (msg.type === "chat_message") {
          appendMsg({ nickname: msg.nickname, text: msg.text, time: msg.time }, true);
        } else if (msg.type === "chat_online") {
          onlineEl.textContent = `在线：${msg.online.length}`;
        }
      } catch { /* ignore */ }
    });

    ws.addEventListener("close", () => {
      // reconnect after 3s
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
