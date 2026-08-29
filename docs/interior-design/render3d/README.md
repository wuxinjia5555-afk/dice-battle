# 无锡强通机械办公楼 1F — 3D 效果图渲染

Blender 5.0 / Cycles 路径追踪。场景全部由脚本生成，尺寸取自甲方《1F 平面图》。

## 重现渲染

```
pip install bpy                       # Blender 作为 Python 模块（含 Cycles）
python3 scene.py hall      1600 220   # 大厅
python3 scene.py office    1600 220   # 车间办公室
python3 scene.py reception 1600 220   # 接待室
```

参数：`<场景> <横向像素> <最大采样数>`。4 核 CPU 上每张约 10–13 分钟。

## 文件

| 文件 | 内容 |
|---|---|
| `scene.py` | 三个场景的几何、灯光、相机；渲染设置 |
| `mats.py` | 程序化 PBR 材质库（地坪、乳胶漆、铝板、拉丝钢、桦木、矿棉板、织物、标线、玻璃） |
| `props.py` | 办公转椅建模；植物模型导入与材质替换 |
| `detail.py` | 真实日轮、环境光遮蔽脏化、陈设道具（杯、键鼠、文件、笔记本、纸箱、垃圾桶、地垫）、numpy 后期 |

## 两个容易踩的坑

1. **直射阳光穿不过玻璃** —— Cycles 把「太阳 → 玻璃 → 地面」当作折射焦散路径。`caustics_refractive=False` 时会被整条剔除，室内永远没有光斑。解决办法是把玻璃对阴影光线设为透明（`obj.visible_shadow = False`），这是建筑可视化的通行做法，`scene.py` 的 `setup()` 里自动处理。
2. **Blender 5 的合成器绕过渲染** —— 给 `scene.compositing_node_group` 赋值后，`bpy.ops.render.render()` 会在 0.1 秒内返回空白图，路径追踪根本不执行。所以后期（光晕、暗角、噪点、分离色调）改用 `detail.post_process()` 以 numpy 实现，在渲染完成后对 PNG 处理。

材质无外部贴图依赖，RAL 色值在 `scene.py` 的 `M()` 中集中定义，经 sRGB→线性色空间转换。

## 第三方资源与授权

盆栽模型 `assets/plant.glb`（未纳入版本库，见下方来源）：

- Khronos glTF Sample Assets — *DiffuseTransmissionPlant*
- © 2024 Darmstadt Graphics Group GmbH（材质与动画：Eric Chadwick），CC BY 4.0
- 原始模型 © 2021 Rico Cilliers，CC0，来自 Poly Haven

**对外发布含此模型的图片时须保留上述署名。** 下载地址：
`https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/DiffuseTransmissionPlant/glTF-Binary/DiffuseTransmissionPlant.glb`
放到 `assets/plant.glb` 即可。

其余几何与材质均为本方案自建，无第三方授权限制。
