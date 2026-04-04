# 骰子对战（Dice Battle）

2D 网页回合制 1v1 原型：**大会合**内双方先掷 AP 骰（第 1～3 会合 1 颗、4～6 会合 2 颗、第 7+ 会合 3 颗 d6，**点数和 ×2** 为 AP），再轮流 **施法** 或 **Pass**；**连续两次 Pass**（中间无施法）或 **双方均无法施放技能** 时结束本大会合。

## 仓库结构

| 目录 | 说明 |
|------|------|
| `engine/` | 规则核心：`applyAction`、AP 阶段、`actionSeq`、`rollLog`、JSON 技能表 |
| `web/` | Vite + TS：热座 / PvE / 联机三种模式 |
| `server/` | WebSocket：2 人房间、服务端权威掷骰、`actionSeq` 幂等 |

## 环境

- Node.js 20+、npm

## 安装

```bash
cd dice-battle
npm install
npm run build -w engine
```

## 前端（本地）

```bash
npm run dev -w web
```

浏览器打开 `http://localhost:5173`。

- **热座**：`?mode=hotseat`（默认）
- **PvE**（玩家 A vs AI B）：`?mode=pve`
- **联机 PvP**：`?mode=online`（需先启动 server）

## 联机服

```bash
npm run dev -w server
```

默认 `ws://localhost:8787`。前端通过环境变量指定地址（见下）。

### 环境变量

| 变量 | 说明 |
|------|------|
| `PORT` | 服务端端口，默认 `8787` |
| `VITE_WS_URL` | 前端构建/开发时 WebSocket 地址，默认 `ws://localhost:8787` |

示例（前端连远程服）：

```bash
set VITE_WS_URL=wss://your.host/ws
npm run build -w web
```

## WebSocket 协议（联机）

连接后服务端发送：

- `{"type":"hello","role":"A"|"B"}`
- `{"type":"state_update","state":{...},"rolls":[...]}`

客户端发送行动（需带序号，与 `state.actionSeq + 1` 一致）：

```json
{ "type": "action", "action": { "type": "pass" }, "seq": 1 }
```

```json
{ "type": "action", "action": { "type": "use_skill", "skillId": "jab" }, "seq": 2 }
```

重复提交同一 `seq` 时，服务端重发当前 `state`（幂等）。

其它：`{"type":"sync_request"}` 拉取全量状态。

## 技能数据

技能表：`engine/src/data/skills.json`（构建时复制到 `dist/data`）。

| id | 名称 | 费用 | 伤害 |
|----|------|------|------|
| `jab` | 刺击 | 4 AP | d6 + 2 |
| `smash` | 重击 | 10 AP | d6 + 5 |

数值已按 **AP×2** 刻度做过一轮粗调（`DEFAULT_MAX_HP = 120`）。

## 测试

```bash
npm run test -w engine
```

## 部署提示

- **前端**：`npm run build -w web`，将 `web/dist` 托管到任意静态站点（Nginx、Vercel、GitHub Pages 等）。
- **后端**：需长期进程托管 WebSocket（云主机、Railway、Fly.io 等），设置 `PORT` 与 HTTPS/WSS。
- 静态页与 WS **可不同源**，注意浏览器混合内容与 WSS。

### 免费公网部署（推荐流程）

已提供 **Render**（WebSocket 后端）与 **Netlify / Vercel**（静态前端）的配置文件：

| 文件 | 用途 |
|------|------|
| [render.yaml](render.yaml) | Render Blueprint，构建引擎 + 启动 `npm run start:server` |
| [netlify.toml](netlify.toml) | Netlify 构建与发布目录 |
| [vercel.json](vercel.json) | Vercel 构建与输出目录 |
| [docs/DEPLOY.md](docs/DEPLOY.md) | **分步说明**：先部署后端拿到 `wss://...`，再设 `VITE_WS_URL` 部署前端 |

要点：线上页面是 **https** 时，联机地址必须是 **`wss://你的后端域名`**，并在 **构建前端前** 设置环境变量 `VITE_WS_URL`。
