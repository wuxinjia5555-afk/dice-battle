// 每个面的点阵位置 [row, col]，1-indexed，3×3 网格
const DOTS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 3], [3, 1]],
  3: [[1, 3], [2, 2], [3, 1]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]],
};

// 让第 N 面朝向观察者所需的骰子旋转角
const SHOW_FACE: Record<number, { x: number; y: number }> = {
  1: { x: 0,   y: 0   },  // 前
  6: { x: 0,   y: 180 },  // 后
  2: { x: 0,   y: -90 },  // 右
  5: { x: 0,   y: 90  },  // 左
  4: { x: -90, y: 0   },  // 上
  3: { x: 90,  y: 0   },  // 下
};

// 六个面的 CSS transform（骰子默认正视角）
const FACES = [
  { t: "translateZ(40px)",               v: 1 },
  { t: "rotateY(180deg) translateZ(40px)", v: 6 },
  { t: "rotateY(90deg) translateZ(40px)",  v: 2 },
  { t: "rotateY(-90deg) translateZ(40px)", v: 5 },
  { t: "rotateX(-90deg) translateZ(40px)", v: 4 },
  { t: "rotateX(90deg) translateZ(40px)",  v: 3 },
];

function dotHtml(v: number): string {
  return DOTS[v]
    .map(([r, c]) => `<i style="grid-row:${r};grid-column:${c}"></i>`)
    .join("");
}

function cubeHtml(): string {
  return `<div class="dcube">
    ${FACES.map((f) => `<div class="dface" style="transform:${f.t}">${dotHtml(f.v)}</div>`).join("")}
  </div>`;
}

async function animateOne(cube: HTMLElement, value: number, ms: number): Promise<void> {
  const spinMs = ms * 0.72;
  const settleMs = ms * 0.28;
  const t = SHOW_FACE[value];

  // 随机旋转圈数（2~4 圈）
  const sX = 720 + Math.random() * 720;
  const sY = 720 + Math.random() * 720;
  // 结束时对齐到目标面
  const fX = Math.round(sX / 360) * 360 + t.x;
  const fY = Math.round(sY / 360) * 360 + t.y;

  await cube.animate(
    [
      { transform: "rotateX(0deg) rotateY(0deg)" },
      { transform: `rotateX(${sX}deg) rotateY(${sY}deg)` },
    ],
    { duration: spinMs, easing: "ease-in", fill: "forwards" },
  ).finished;

  await cube.animate(
    [
      { transform: `rotateX(${sX}deg) rotateY(${sY}deg)` },
      { transform: `rotateX(${fX}deg) rotateY(${fY}deg)` },
    ],
    { duration: settleMs, easing: "cubic-bezier(0.1,0.8,0.15,1)", fill: "forwards" },
  ).finished;
}

/**
 * 显示掷骰动画浮层。
 * @param app   游戏根元素（overlay 会追加进来）
 * @param values 骰子点数数组（已由引擎计算好）
 * @param label  浮层标题
 * @param ms     总动画时长（毫秒），默认 4000
 */
export async function showDiceRoll(
  app: HTMLElement,
  values: number[],
  label: string,
  ms = 4000,
): Promise<void> {
  const overlay = document.createElement("div");
  overlay.className = "dice-overlay";
  overlay.innerHTML = `
    <div class="dice-card">
      <div class="dice-title">${label}</div>
      <div class="dice-row">
        ${values.map((_, i) => `<div class="dscene" data-i="${i}">${cubeHtml()}</div>`).join("")}
      </div>
      <div class="dice-sum" style="opacity:0">
        🎲 ${values.join(" + ")}${values.length > 1 ? ` = <strong>${values.reduce((a, b) => a + b, 0)}</strong>` : ""}
      </div>
    </div>`;
  app.appendChild(overlay);

  await new Promise<void>((r) => setTimeout(r, 200));

  // 多颗骰子错开 150ms 依次落下
  const stagger = 150;
  const perMs = ms - stagger * (values.length - 1);

  await Promise.all(
    values.map(
      (v, i) =>
        new Promise<void>((res) =>
          setTimeout(async () => {
            const cube = overlay.querySelector<HTMLElement>(`[data-i="${i}"] .dcube`)!;
            await animateOne(cube, v, perMs);
            res();
          }, i * stagger),
        ),
    ),
  );

  // 显示结果
  const sumEl = overlay.querySelector<HTMLElement>(".dice-sum")!;
  sumEl.style.transition = "opacity 0.3s";
  sumEl.style.opacity = "1";

  await new Promise<void>((r) => setTimeout(r, 1500));

  overlay.style.transition = "opacity 0.25s";
  overlay.style.opacity = "0";
  await new Promise<void>((r) => setTimeout(r, 250));
  overlay.remove();
}
