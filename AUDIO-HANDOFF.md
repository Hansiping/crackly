# iPhone 首次滑动无声：排查与交接

分支 `crackly/audio-fix`，基于 `crackly/app` 的 `e49ca77`。未改 `main`，未合并，未部署。

## 结论

**“第一次打开网页，直接滑动就有声音”在 iPhone 上做不到，本分支也没有做到。** 这是 WebKit 的授权规则，不是 Crackly 的监听或时机写错。
同一手势里的松手也不会授权，所以补播破壳声同样没有机会。只有轻点才算数，点过一次后，滑动会一直有声。

本分支做的是把这个限制变成自然的第一步：玩具下方原有的状态文字，在 iPhone 上先显示“轻点一下开声，再揉捏”。
轻点闹钟会响铃作答，提示随即消失。没有弹窗，没有开场页。

## 根因

### 1. 滑动不是“轻点”，拿不到声音授权

| 证据 | 内容 | 强度 |
|---|---|---|
| [WKTouchEventsGestureRecognizer.mm](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/ios/WKTouchEventsGestureRecognizer.mm) | iOS 给每次触摸打 `isPotentialTap` 标记：单指、横竖位移各不超过 **45 点**、不超过 **0.75 秒**。一旦超出，本次触摸不再恢复 | WebKit 源码 |
| [AudioContext.cpp](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/webaudio/AudioContext.cpp) | `willBeginPlayback()` 在没有短时用户激活时直接返回 false，`resume()` 的 Promise 一直挂起，不报错。例外只有正在录音，以及针对特定网站的内部兼容开关 | WebKit 源码 |
| [WebKit bug 212117](https://bugs.webkit.org/show_bug.cgi?id=212117) | “拖动之后，touchend/mouseup 里不允许开始播放”。轻点正常，播放成功一次后不再受限。2020 年提交，读到的页面仍为 NEW | 与反馈完全一致 |
| [WebKit bug 149367](https://bugs.webkit.org/show_bug.cgi?id=149367) | Apple 工程师解释 touchstart 可能是滚动的开始，touchend 才是正确的解锁事件 | 官方表态 |
| [PlayCanvas #4760](https://github.com/playcanvas/engine/issues/4760) | 首次操作是滑动时 iOS 声音无法启动，Android 正常 | 独立复现 |
| [cuelume #17](https://github.com/danielwh2/cuelume/issues/17) | iPhone 事件记录：以滑动结束的触摸没有任何激活，只有轻点有 | 只读到搜索摘要，原页未能打开 |

**推断的部分**：把 `isPotentialTap` 换算成用户激活的那段 iOS 代码，在公开仓库里没有找到。两端的代码、公开 bug 和真机反馈吻合，但中间这一步是推断。
诊断面板（见下）可以在真机上一分钟内证实或推翻它。

首次捏碎闹钟本身就要按住约 0.8 秒，所以即使几乎不移动，长按到碎也会超过 0.75 秒。

### 2. 为什么测试一直通过

Chromium 在滑动后的 touchend 也会授权。原来的 A12 测的是 Chromium 的规则，因此必然通过。

### 3. Service Worker 确实会让旧版本持续生效

W3 实测：发布新版后**刷新两次，打开的仍是旧版**。新版要等点击“有新版本，点此刷新”或关掉所有标签页才接管。
这不是无声的根因，但之前几轮真机测试可能有一部分测的是旧代码。本分支没有改这里的行为。

### 逐项回答

| 问题 | 结论 |
|---|---|
| touchstart / pointerdown | 不授权。此时浏览器还不知道是点还是滑 |
| touchmove / pointermove | 不授权 |
| touchend / pointerup | 仅当整次触摸仍算轻点 |
| `touch-action:none`、passive、`setPointerCapture` | 不影响。轻点判定只看手指数量、位移和时间。应用也没有对触摸调用 `preventDefault` |
| AudioContext 创建时机 | 不是原因。提前创建后在轻点里 `resume()` 可以启动 |
| `audioSession='playback'` | 只影响静音拨片等输出方式，不授予播放权限 |
| 静音音频、隐藏 `<audio>` 等技巧 | 同样需要用户激活，无法绕过 |

## 修改内容

| 文件 | 内容 |
|---|---|
| `src/main.tsx` | iPhone/iPad 首次进入时，状态文字提示轻点；任何浏览器在手势结束 350 毫秒后音频仍未启动，也会提示；启动后自动消失，静音时不显示 |
| 同上 | 首次轻点玩具时保留“按压”声（闹钟响铃），不再被很轻的松手声覆盖；点其他位置时播放一次很短的确认声 |
| `src/style.css` | 提示的底色与轻微呼吸动画，遵循“减弱动态效果” |
| `src/dev/audio-debug.ts` | 诊断面板，仅开发模式或 `VITE_AUDIO_DEBUG=1` 构建可用，正式构建中不存在（S6 检查） |
| `tests/mobile/*` | 新增 `first-swipe.test.mjs`、`webkit.test.mjs`、iPhone 规则模型 `iosTapRule` |

- 不靠 UA 判断 iPhone，而用 `CSS.supports('-webkit-touch-callout','none')`。
- 没有新增依赖。右上角声音开关、物理、玩具和印字没有改动。
- 测试的音量采样窗口从 46 毫秒加长到 0.7 秒。原来机器一忙就会漏掉短音。A11 在本机 `e49ca77` 上失败，加长后通过。

## 测试结果

| 环境 | 能证明什么 | 结果 |
|---|---|---|
| Chromium，原生规则 | 允许滑动解锁的浏览器照常有声，且不出现提示 | S1、A12 通过 |
| Chromium + iPhone 规则**模型** | 首滑无声且有提示、无积压；轻点后有声；六款首次滑动都有声；静音正确 | S2–S6 通过 |
| 真实 WebKit 引擎（WebKitGTK 2.52.6，Linux） | 没有激活时 WebKit 自己扣住声音；真实点击后时钟前进、有波形输出；之后滑动有声 | K1 通过 |
| **真实 iPhone** | 唯一能证明用户听得到的测试 | **未做** |

- 模型是按源码写的，不是 Safari。WebKitGTK 没有 iOS 的轻点判定，不能代替 iPhone。
- 判断有声看三项：状态、`currentTime` 前进、实际波形峰值。它们仍不能证明扬声器出声。
- 全部浏览器测试：53 通过，1 失败，4 跳过（照片功能已下线）。三个单元测试脚本全部通过。
- 失败的是 A9（破壳瞬间音量超过满幅）。它在 `e49ca77` 上同样失败，与本题无关，未处理。

运行：

```bash
npm ci && npm run build
node --test tests/mobile/first-swipe.test.mjs tests/mobile/audio.test.mjs
sudo apt-get install webkit2gtk-driver xvfb dbus && node --test tests/mobile/webkit.test.mjs   # 仅 Linux，未安装时自动跳过
```

## 剩余限制

1. 首次连续滑动在 iPhone 上仍然无声。用户忽略提示直接捏碎，会看到“还没声音？轻点一下就好”。
2. 每次刷新都要重新轻点一次。授权只在当前页面有效。
3. iPad 接鼠标或触控板时点击规则不同，提示仍会先出现，点一下即消失。
4. 主屏幕应用（PWA）未测，预计规则相同。
5. 不建议用录音权限绕过。它会弹出麦克风授权，比轻点更打扰。
6. 若一定要“滑动即有声”，只能用原生壳（WKWebView 可关闭媒体手势要求）。

## 真机验收

**先排除旧缓存**：用无痕标签页打开；普通标签页若出现“有新版本”，先点它。

不部署也能测（手机与电脑同一 Wi-Fi）：

```bash
npm run dev -- --host      # 手机打开 http://电脑IP:5173/?audio-debug=matrix
```

| # | 操作 | 预期 |
|---|---|---|
| 1 | 刷新，不点任何地方，直接滑动闹钟到碎 | 无声；面板显示 `not a tap`、`active false`；文字变为“还没声音？轻点一下就好” |
| 2 | 接着轻点一下页面 | 立刻有短声，提示消失，没有一串积压的声音 |
| 3 | 复原后直接滑动 | 滑动过程中有铃声、开裂和破壳声 |
| 4 | 刷新，轻点闹钟 | 闹铃响一次；之后滑动有声 |
| 5 | 刷新，点选另外五款再滑动 | 每款都有声 |
| 6 | 静音、滑动、开声、滑动 | 无声，然后有声 |
| 7 | 切到其他 App 再回来滑动 | 有声；若无声，会再次提示轻点 |
| 8 | 静音拨片开、关各试一次 | 记录结果 |

第 1 步若**意外有声**，或面板在滑动后显示 `active true`，说明推断不对。请点 `select log` 复制日志发回。
面板上的 `clock moving` 和 `level` 都正常却听不到，则是音量、静音拨片或蓝牙的问题。

`matrix` 会额外创建试验用音频上下文，验收听感时请改用 `?audio-debug`，或不带参数。

## 给 Codex 的建议

- 合并后请先完成上表 1–4，再对外说“首次声音已改善”。不要写成“首次滑动无声已修复”。
- 可另行决定：页面尚未被触摸时让新版 Service Worker 自动接管，避免用户刷新后仍是旧版。
