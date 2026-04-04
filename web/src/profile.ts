const STORAGE_KEY = "wz_profile";
const wsUrl = import.meta.env.VITE_WS_URL ?? "ws://localhost:8787";
const httpBase = wsUrl.replace(/^wss?:\/\//, "https://").replace(/^ws:\/\//, "http://");

export type Profile = { uuid: string; nickname: string };

function genUuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function loadProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

function saveProfile(p: Profile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

async function fetchWithRetry(url: string, options?: RequestInit, retries = 3): Promise<Response> {
  for (let i = 0; i < retries; i++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch {
      if (i === retries - 1) throw new Error("网络连接失败，服务器可能正在唤醒，请稍候再试");
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw new Error("网络连接失败");
}

async function checkAvailable(name: string): Promise<boolean> {
  const res = await fetchWithRetry(`${httpBase}/nickname/check?name=${encodeURIComponent(name)}`);
  const data = (await res.json()) as { available: boolean };
  return data.available;
}

async function registerNickname(nickname: string, uuid: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetchWithRetry(`${httpBase}/nickname/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname, uuid }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (res.ok) return { ok: true };
  return { ok: false, error: data.error };
}

/**
 * 如果已有 profile 则直接返回；
 * 否则在 app 内渲染昵称设置页，等待用户完成后返回 profile。
 */
export function ensureProfile(app: HTMLElement): Promise<Profile> {
  const existing = loadProfile();
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve) => {
    app.innerHTML = `
      <div class="profile-setup">
        <div class="profile-card">
          <div class="profile-title">👋 欢迎来到王哲游戏</div>
          <p class="profile-sub">请设置你的昵称（最多 12 个字符）</p>
          <input
            id="nickname-input"
            class="nickname-input"
            type="text"
            maxlength="12"
            placeholder="输入昵称…"
            autocomplete="off"
          />
          <div id="nickname-msg" class="nickname-msg"></div>
          <button id="nickname-submit" class="nickname-submit" disabled>确认</button>
        </div>
      </div>
    `;

    const input = app.querySelector<HTMLInputElement>("#nickname-input")!;
    const msg = app.querySelector<HTMLElement>("#nickname-msg")!;
    const btn = app.querySelector<HTMLButtonElement>("#nickname-submit")!;

    let checkTimer: ReturnType<typeof setTimeout> | null = null;
    let lastChecked = "";
    let isAvailable = false;

    function setMsg(text: string, color: string) {
      msg.textContent = text;
      msg.style.color = color;
    }

    input.addEventListener("input", () => {
      const val = input.value.trim();
      btn.disabled = true;
      isAvailable = false;

      if (val.length === 0) { setMsg("", ""); return; }
      setMsg("检查中…", "#9aa3b5");

      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = setTimeout(async () => {
        if (val !== input.value.trim()) return;
        lastChecked = val;
        try {
          const avail = await checkAvailable(val);
          if (input.value.trim() !== lastChecked) return;
          if (avail) {
            setMsg("✓ 可以使用", "#34d399");
            isAvailable = true;
            btn.disabled = false;
          } else {
            setMsg("✗ 昵称已被使用", "#f87171");
          }
        } catch (e: unknown) {
          const msg2 = e instanceof Error ? e.message : "网络错误，请重试";
          setMsg(msg2, "#f87171");
        }
      }, 500);
    });

    btn.addEventListener("click", async () => {
      const val = input.value.trim();
      if (!val || !isAvailable) return;
      btn.disabled = true;
      setMsg("注册中…", "#9aa3b5");

      const uuid = genUuid();
      const result = await registerNickname(val, uuid);
      if (result.ok) {
        const profile: Profile = { uuid, nickname: val };
        saveProfile(profile);
        resolve(profile);
      } else {
        setMsg(result.error ?? "注册失败，请重试", "#f87171");
        btn.disabled = false;
      }
    });

    input.focus();
  });
}
