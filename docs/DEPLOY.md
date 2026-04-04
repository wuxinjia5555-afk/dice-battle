# 免费部署到公网（WebSocket 后端 + 静态前端）

联机模式需要 **两个地址**：  
1）长期运行的 **Node WebSocket 服务**（免费档一般会休眠，首连可能慢几秒～一分钟）；  
2）**静态网页**（Vite 构建的 `web/dist`）。

下面以 **Render（后端）+ Netlify（前端）** 为例（均为常见免费额度，政策以官网为准）。

## 架构

```
浏览器 (https://你的站点.netlify.app)
    → 静态资源
    → WebSocket wss://你的服务.onrender.com
```

`https` 页面只能连 **`wss://`**，不能用裸 `ws://`。

---

## 第一步：把后端挂到 Render（免费）

1. 把本仓库推到 **GitHub**（或 GitLab / Bitbucket）。
2. 打开 [render.com](https://render.com) 注册并 **New → Web Service**，连接仓库。
3. 配置示例：
   - **Root Directory**：留空（仓库根目录即 `dice-battle` 根）。
   - **Build Command**：`npm install && npm run build -w engine`
   - **Start Command**：`npm run start -w server`
   - **Instance Type**：Free
4. 创建后等待部署成功，记下公网地址，例如：  
   `https://dice-battle-ws.onrender.com`  
   浏览器打开该地址应看到纯文本 `dice-battle ok`（用于健康检查）。  
   WebSocket 地址为（**注意是 wss 且一般无路径**）：  
   `wss://dice-battle-ws.onrender.com`

> Render 会把 `PORT` 注入进程，项目里已使用 `process.env.PORT`，无需改代码。

---

## 第二步：把前端挂到 Netlify（免费）

1. [netlify.com](https://www.netlify.com) → **Add new site** → Import 同一仓库。
2. 构建设置：
   - **Build command**：`npm install && npm run build -w engine && npm run build -w web`
   - **Publish directory**：`web/dist`
3. **关键**：在 Netlify → **Site settings → Environment variables** 里新增：
   - **Key**：`VITE_WS_URL`
   - **Value**：`wss://dice-battle-ws.onrender.com`（换成你 Render 上的主机名，协议必须是 **wss**）
4. 保存后 **Trigger deploy** 重新构建（环境变量要在构建时注入，Vite 才会写进前端包）。

部署完成后，打开 Netlify 给的 `https://xxx.netlify.app`，进入 **联机 PvP** 模式即可。

---

## 备选：前端用 Vercel

仓库根已提供 `vercel.json`。在 Vercel 项目里同样设置环境变量 **`VITE_WS_URL`** = `wss://你的Render地址`，再部署。

---

## 常见问题

| 现象 | 处理 |
|------|------|
| 联机连不上 | 确认 `VITE_WS_URL` 为 **wss**，且与 Render 域名一致；重新部署前端。 |
| 很久才有响应 | 免费后端休眠，第一次请求会唤醒实例，属正常现象。 |
| 只两个人玩 | 当前服务端是单房间 1v1；多房间需后续扩展。 |

---

## 仅用 Docker 的说明

若平台支持 Dockerfile，可在仓库根使用自建镜像（需自行维护 `Dockerfile` 与 `PORT`）。多数免费 PaaS 用上述「Render 构建命令 + Start Command」即可，不必强制 Docker。
