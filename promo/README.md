# Crackly 15 秒推广片

1080×1350（4:5）· 30 fps · 450 帧 · H.264 + AAC。画面和声音都由代码生成，没有录屏，没有生成式图像或视频。

片中的六款玩具直接运行 `src/toy/engine.ts`、`src/objects/*`、`src/toy/materials.ts`；碎裂声直接调用 `src/toy/sound.ts`。
**`promo/` 之外没有改动任何文件**，它也不在根目录 `tsconfig` 与 `vite build` 的范围内，不影响线上构建。

## 重新渲染

需要 Node 22+、Google Chrome（或 Chromium）、ffmpeg（含 libx264）。

```bash
npm ci                          # 仓库根目录
cd promo && npm ci
node capture-app.mjs            # ① 拍摄真实应用界面 → out/app/
node render.mjs                 # ② 逐帧渲染 → out/picture.mkv + out/hits-0.json
node audio/render.mjs           # ③ 按②记录的事件离线合成声音 → out/audio.wav
node deliver.mjs                # ④ 合成并自检 → out/deliver/
```

常用选项：

- 静帧：`node render.mjs --stills 0,2.3,14.5`
- 快速预览：`node render.mjs --samples 1 --step 2 --out out/preview.mkv`
- 分段并行：`--from 0 --to 6.5 --out out/p1.mkv` 与 `--from 6.5 --to 15 --out out/p2.mkv`，`deliver.mjs` 会自动拼接 `p*.mkv`。
  `picture.mkv` 与 `p*.mkv` 同时存在时以分段为准；重渲前请清掉旧的 `out/p*.mkv` 和 `out/hits-*.json`。
- 指定浏览器：环境变量 `CRACKLY_CHROME`

正式质量每帧 8 个采样。无显卡的 2 核机器约需 40 分钟，有显卡会快很多。
正常使用本机显卡时，抗锯齿像素会与软件渲染有细微差别，动作和时间完全一致。

## 文件

| 文件 | 作用 |
|---|---|
| `cues.json` | 唯一的时间表：按压、慢动作、镜头、字幕、转场、落版、声音 |
| `timeline.ts` | 关键帧插值、弹簧、镜头与快门采样 |
| `main.ts` | `window.renderAt(t)`：合成一帧 |
| `scenes/toy.ts` | 按固定步长驱动真实引擎，薄透镜景深 |
| `scenes/letters.ts` | 充气立体字：解泊松方程把字形“吹”起来 |
| `scenes/liquid.ts` | 液体转场与“一滩变六滴”的形变 |
| `scenes/type.ts` | 字幕与 ∞ |
| `capture-app.mjs` | 用真实点击和键入操作生产构建，步进时钟逐帧截图 |
| `audio/mix.ts` | OfflineAudioContext 音轨 |
| `render.mjs` / `deliver.mjs` | 逐帧输出 / 编码与验收 |

## 确定性

- 物理按 1/240 秒固定步长推进，`Math.random` 在建引擎时换成固定种子。
- 往回跳帧时会重建引擎并从镜头起点重放，所以任意一帧单独渲染都与连续渲染一致。
- 引擎用 `emit` 报出的 press / crack / break / release 时间写入 `out/hits-*.json`，声音只认这份记录。
- 引擎的相机不对外公开。`vite.config.ts` 只在宣传片构建里给 `createToy()` 的返回值加一个句柄；源码变动导致锚点失效时会直接报错。

## 参考与许可

- 工作方式参考 [mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15)（MIT，© Vincentwei1021）：
  `renderAt(t)` 约定、单一 cue 表、事件驱动声音、rubric 自检。`render.mjs` 是按这个约定重写的，没有复制其代码、成片、品牌、音乐或采样。
- 字体：Fredoka、Gelasio（均为 SIL OFL 1.1，npm 包 `@fontsource/*`）。渲染机上的系统字体见 `QA.md`。
- three.js：MIT。
