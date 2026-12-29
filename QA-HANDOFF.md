# 第三轮 QA 报告

- 被测提交：先测指定基线 `683992c`。测试期间 `crackly/app` 先后更新到 `20b1833`、`4495bb0`，最终在 **`4495bb0`** 上完整重跑，本分支也已快进到该提交。除注明外，下文数据以 `4495bb0` 为准。
- 环境：Linux，无界面 Chromium 159，软件渲染，Node 22，触摸为浏览器底层模拟输入。
- **没有任何一项在 iPhone、Android 真机或 Safari 上测过。** Safari 引擎在本环境无法安装。
- 结果：49 项自动测试，**34 项通过、11 项失败、4 项跳过**（照片已下线）。失败项都对应下面的问题。`tests/worries.mjs` 与 `tests/print-cycle.mjs` 共 7 / 7 通过，构建通过。
- 应用本报告末尾的补丁后：43 项通过、2 项失败（A9、P3，均为已知未修）、4 项跳过。

## 问题清单

| 编号 | 级别 | 问题 | 对应测试 |
|---|---|---|---|
| 1 | **P0** | 新用户第一次长按全程无声，松手后积压的声音一起爆出 | A1、A2 |
| 2 | **P1** | 部分托管平台上离线功能完全不生效（上线前确认托管后可能升为 P0） | W2 |
| 3 | **P1** | 应用开着时不检查新版本，也没有更新提示 | W4 |
| 4 | **P1** | 启动和首次切到额度卡、爱心时明显卡住 | P3 |
| 5 | **P1** | 手机横屏时玩具只有约 160px，复原按钮在屏幕外 | T10（844×390、667×375） |
| 6 | P2 | 破壳音瞬间超过满幅，可能轻微破音 | A9 |
| 7 | P2 | 窄屏语言按钮宽 37px，小于 44px | T10（320、360 宽） |
| 8 | P2 | 切到后台后音频上下文仍在运行 | T5 的诊断输出 |

### 1. P0 首次长按无声，松手爆音

- **复现**：新开页面，不点任何按钮，直接长按玩具 1.5 秒后松手。
- **实测**：按住期间音频状态为 `suspended`，按压、开裂、破壳共 71 个声源积压（旧基线为 41 个）；松手后状态变为 `running`，积压的声音一起播放。现在默认就是闹钟，新用户第一次会听不到铃声。
- **原因**：浏览器规定触摸"按下"不算用户激活，"抬起"才算。`main.tsx` 只在 `pointerdown` 创建和恢复音频。先点过按钮也没用，因为按钮没有解锁音频。
- **建议**：在 `pointerup`、`click`、`keydown` 捕获阶段统一解锁；音频未运行时不要排入声音。补丁已验证。
- **限制**：如果用户的第一个动作就是长按，这一次仍会无声，网页无法绕过。建议产品上加一个"轻点开始"的首屏动作。
- **注意**：Playwright 的 `page.evaluate` 自带用户手势，会掩盖此问题。测试里用 `coldPhone` 规避。

### 2. P1 `/index.html` 重定向导致离线失效

- **复现**：用把 `/index.html` 308 重定向到 `/` 的静态服务器打开应用。
- **实测**：Service Worker 安装失败，从未激活，断网后打不开。
- **原因**：`sw.js` 用 `redirect:'error'` 请求 `/index.html`。部分静态托管默认会做这种重定向，需按最终平台确认。
- **建议**：改为请求 `/`，仍以 `/index.html` 为键缓存。补丁已验证。

### 3. P1 新版本不被发现

- **复现**：打开应用，服务器发布新版，刷新页面并等待。
- **实测**：刷新后 20 秒内没有自动发现新版（另一次观察 48 秒仍没有）。主动调用 `update()` 后能下载，关闭所有页面再打开才生效，旧缓存正确清除。
- **原因**：代码只注册一次，不主动检查。主屏幕应用常从后台恢复而不是重新加载，可能更久停在旧版（推断，真机未测）。
- **建议**：启动时和回到前台时调用 `registration.update()`，发现新版后显示"点此刷新"。补丁已验证：提示出现，点击后只重载一次并进入新版。

### 4. P1 启动和首次切换卡顿

CPU 降速 4 倍下测得，只用于前后对比，不代表具体手机：

| 项目 | 现在 | 用补丁后 |
|---|---|---|
| 启动最长阻塞 | 2003 ms | 1448 ms |
| 首次切到额度卡 | 504 ms | 665 ms（未改善） |
| 首次切到爱心 | 546 ms | 628 ms（未改善） |
| 再次切换 | 3–77 ms | 1–48 ms |
| 闹钟复原 | 73–118 ms | 39–56 ms |

- **原因**：启动时先完整生成草莓，马上又生成默认的闹钟，草莓白做；空闲预建只包含三款基础玩具，不含额度卡和爱心；每次复原都重画 1024×1024 表盘。
- **建议**：直接以默认玩具启动、缓存表盘画布（补丁已验证）。注意 `textPrint` 会直接画在传入的画布上，缓存必须先复制再用，否则会留下残字；补丁已这样处理。
- **仍需处理（未验证）**：把额度卡和爱心加入 `engine.ts` 的 `prepare()` 空闲预建；更彻底的做法是把 `buildBody` 移到 Web Worker。补丁后 P3 仍会失败，属预期。首次切换在补丁后三次测量都略慢，我没有查明原因，不应视为改善。

### 5. P1 横屏布局

- **复现**：手机横屏，或视口设为 844×390。
- **实测**：玩具 160px（390×844 竖屏为 362px），复原按钮超出屏幕下沿 8px；667×375 为 154px 和 17px。
- **建议**：矮横屏改左右两栏。补丁已验证：玩具变为 296px，按钮在屏内。

### 6–8. P2

- **6**：离线渲染单次破壳峰值 1.2–1.8，每次超过满幅的时间平均 0.04–0.7 ms，冰晶最明显。时间很短，真机未必听得出。建议在压缩器后加约 0.6 倍总增益，再试听（未验证）。
- **7**：给顶栏按钮加 `min-width:44px`，已包含在补丁中。
- **8**：建议页面隐藏时 `audio.suspend()`，回来后由下次触摸恢复（未验证）。

旧基线上还发现"输入文字会把当前物件换成草莓"，新版已修复，T9 通过。

## 通过的项目

**音效**
- 六款的按压、开裂、破壳、揉捏都有声音，无报错。
- 巧克力开头没有电子音：单一音高的能量占比 0.03–0.09，闹铃作对照为 0.93。
- 按住时静音会立即关闭音频，之后没有新声源；静音中破壳、再开声，揉捏音正确。
- 快速开关声音 12 次，最多只有一个音频上下文。
- 闹铃在开裂、松手、复原、换款时都会立即切断。
- 快速点击没有出现无限叠加。

**手机交互**
- 快速轻点 25 次不误破壳、不误计数；破壳后快速揉 25 次计数不变。
- 滑出区域后松手、系统取消触摸、第二根手指，均不卡住、不重复计数。
- 按压中切后台再返回（**模拟事件**）：后台不会破壳，返回后可继续玩。
- 按压中横竖屏切换、沉浸模式进出、WebGL 上下文丢失后恢复，均正常。
- 320–768 宽的七种竖屏尺寸无横向滚动，复原按钮都在屏内。

**内存与 GPU**：第 5 轮到第 20 轮 GPU 资源数完全不变（缓冲 71、贴图 13、着色程序 18），内存 52.3 → 52.6 MB，画布始终 1 个。连续破壳并复原 20 次同样稳定，计数准确。未发现泄漏。

**输入框**（新版）
- 编辑时玩具隐藏且按不到，收起后恢复，计数保留。
- 关键词选中对应玩具，其他文字印在当前玩具上，点 × 可清除；提交后输入框失焦；中文拼音组字不被打断。
- 印字在换款和复原后保留，破壳后立即复原也没有残字，巧克力和闹钟表盘均已核对。
- 窗口缩到 390×400、360×330、320×260 模拟键盘弹出时，输入框和提示都可见。
- 文字未写入存储、网址或网络请求。

**照片**
- 新版：中英文界面都没有照片入口、裁剪文案或文件选择器。
- 旧基线 `683992c`：上传、换基础款、复原、移除均正确；损坏文件有提示；4800 万像素图片可用；迟到的照片不会贴错玩具。选照片后没有上传请求，没有第三方域名，没有写入本地存储或离线缓存，刷新后消失。均用合成测试图。测试保留，功能恢复后自动启用。
- 旧基线遗留，恢复功能时请注意：在爱心上选照片会变成草莓；去过额度卡、闹钟或爱心后照片会丢失。

**离线**：服务器关闭后可重新打开（含带参数的网址），图片完整。更新中途某个文件缺失时，旧版仍可离线使用。图标尺寸正确。

## 未测，需要真机确认

1. iPhone Safari 和主屏幕应用的首次触摸音频、来电或 Siri 中断后的恢复。
2. **iPhone 静音拨片**：据我所知网页合成音在静音模式下可能完全无声，用户会以为坏了。请优先确认。若属实，可试 `navigator.audioSession.type='playback'`（未验证）。
3. 真机帧率、发热、耗电。软件渲染的帧率没有参考价值，本报告不给帧率结论。
4. iPhone 报告的 CPU 核心数可能让引擎误判为低配设备而降低画质，请在真机上查看 `navigator.hardwareConcurrency`（引擎以 ≤4 为低配）。
5. 音色好不好听、震动手感、真实键盘和联想栏、真实后台切换、iOS 清理缓存后的离线表现、正式域名下的安装。

## 运行测试

```
npm ci && npm run build
node --test --test-concurrency=1 tests/mobile/*.test.mjs
```

需要本机有 playwright-core 和 Chromium。找不到时设置 `PLAYWRIGHT_CORE`（模块目录）和 `CHROMIUM`（浏览器路径）。未新增项目依赖。全套在本环境约需 15–20 分钟。性能数值受机器影响。

## 已验证的补丁

覆盖问题 1、2、3、5、7 和问题 4 的一部分，基于 `4495bb0`，在临时副本中跑过同一套完整测试。应用方式：保存为 `qa.patch` 后执行 `git apply qa.patch`。

```diff
--- a/src/contract.ts
+++ b/src/contract.ts
@@ -8,4 +8,4 @@
   setPrint?(image: HTMLCanvasElement | null): void
   dispose(): void
 }
-export type MountToy = (host:HTMLElement, flavor:Flavor, emit:(event:ToyEvent)=>void)=>Toy
+export type MountToy = (host:HTMLElement, flavor:Flavor, emit:(event:ToyEvent)=>void, worry?:Worry)=>Toy
--- a/src/main.tsx
+++ b/src/main.tsx
@@ -7,15 +7,44 @@
 import {matchWorry} from './objects/match'
 import {label} from './objects/models'
 import {change, destination, initial, type Cycle, type Model} from './print-cycle'
+import type {Worry} from './contract'
 import './style.css'
 const modules=import.meta.glob<{mountToy:MountToy}>('./toy/index.ts',{eager:true})
 const worries=['alarm','limit','heart'] as const
 const flavors=['strawberry','chocolate','ice'] as const
 let audio:AudioContext|undefined
 const sounds=createToySounds('strawberry')
+const labels=new Map<Worry,HTMLCanvasElement>()
+/** Always a copy: textPrint() draws on the canvas it is given, so a shared one would keep old worries. */
+function labelFor(key:Worry){
+ let c=labels.get(key)
+ if(!c)labels.set(key,c=label(key))
+ const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height
+ copy.getContext('2d')!.drawImage(c,0,0)
+ return copy
+}
+/** Home-screen apps are resumed, not reloaded, so ask for updates on start and whenever we become visible. */
+function watchUpdates(found:(worker:ServiceWorker)=>void){
+ if(!import.meta.env.PROD||!('serviceWorker' in navigator))return
+ const sw=navigator.serviceWorker
+ // The very first install also fires controllerchange; only later ones are upgrades.
+ let had=!!sw.controller,reg:ServiceWorkerRegistration|undefined,gone=false
+ const check=()=>{if(!document.hidden)void reg?.update().catch(()=>{})}
+ const swap=()=>{if(had)location.reload();else had=true}
+ sw.addEventListener('controllerchange',swap);document.addEventListener('visibilitychange',check)
+ sw.register('/sw.js',{updateViaCache:'none'}).then(r=>{
+  if(gone)return
+  reg=r
+  const ready=()=>{if(r.waiting&&sw.controller)found(r.waiting)}
+  r.addEventListener('updatefound',()=>r.installing?.addEventListener('statechange',ready))
+  ready();check()
+ }).catch(error=>console.warn('Offline mode unavailable',error))
+ return ()=>{gone=true;sw.removeEventListener('controllerchange',swap);document.removeEventListener('visibilitychange',check)}
+}
 function App(){
  const [zh,language]=useState(navigator.language.startsWith('zh')),[mute,silence]=useState(false),[stress,write]=useState('')
- const [focus,immerse]=useState(false)
+ const [focus,immerse]=useState(false),[fresh,offer]=useState<ServiceWorker|null>(null)
+ useEffect(()=>watchUpdates(offer),[])
  const [count,setCount]=useState(()=>{try{return Number(localStorage.cracked)||0}catch{return 0}})
  const [cycle,renderCycle]=useState(initial)
  const current=useRef(initial)
@@ -39,7 +68,8 @@
  function escape(e:KeyboardEvent){if(e.key==='Escape')immerse(false)}
  window.addEventListener('keydown',escape)
  function emit(e:ToyEvent){
- sounds.play(muted.current?undefined:audio,e)
+ // A locked context would queue everything and play it as one burst when the finger lifts.
+ sounds.play(muted.current||audio?.state!=='running'?undefined:audio,e)
  if(e==='break'&&!current.current.broken){
    const next=change(current.current,{type:'break'})
    current.current=next
@@ -53,8 +83,11 @@
    navigator.vibrate?.(22)
  }
  }
+ // Touch only unlocks audio when the finger lifts, so use every tap on the page.
+ function unlock(){if(!muted.current&&window.AudioContext){audio??=new AudioContext();if(audio.state!=='running')void audio.resume()}}
+ for(const type of ['pointerup','click','keydown'])window.addEventListener(type,unlock,true)
  const mount=modules['./toy/index.ts']?.mountToy??fallback
- try{toy.current=mount(host,'strawberry',emit)}catch{host.replaceChildren();toy.current=fallback(host,'strawberry',emit)}
+ try{toy.current=mount(host,'strawberry',emit,worries[0])}catch{host.replaceChildren();toy.current=fallback(host,'strawberry',emit)}
  enable(!!toy.current.setPrint)
  show(toy.current.setPrint?initial:{...initial,model:'strawberry'})
  let id=-1,frame=0,x=.5,y=.5,start=0,a=0,b=0
@@ -71,19 +104,19 @@
  function stop(){if(id===-1)return;id=-1;cancelAnimationFrame(frame);toy.current?.squeeze(x,y,0)}
  host.onpointerdown=e=>{
  if(id!==-1||e.button!==0)return
- if(!muted.current&&window.AudioContext){audio??=new AudioContext();void audio.resume()}
+ unlock()
  id=e.pointerId;host.setPointerCapture(id);move(e);a=x;b=y;start=performance.now();tick()
  }
  host.onpointermove=move
  host.onpointerup=host.onpointercancel=host.onlostpointercapture=e=>{if(id===e.pointerId)stop()}
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop)
  host.addEventListener('resettoy',stop)
- return ()=>{clearTimeout(fade.current);stop();window.removeEventListener('keydown',escape);toy.current?.dispose();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop)}
+ return ()=>{for(const type of ['pointerup','click','keydown'])window.removeEventListener(type,unlock,true);clearTimeout(fade.current);stop();window.removeEventListener('keydown',escape);toy.current?.dispose();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop)}
  },[])
  useEffect(()=>{try{localStorage.cracked=String(count)}catch{}},[count])
  function paint(next:Cycle){
    const key=next.model
-   const base=key==='alarm'||key==='limit'?label(key):null
+   const base=key==='alarm'||key==='limit'?labelFor(key):null
    toy.current?.setPrint?.(next.ink?textPrint(next.ink,base):base)
  }
  function show(next:Cycle){
@@ -126,6 +159,7 @@
  },[editing])
  const prompt=editing&&!ink
  return <main data-prompt={prompt} className={focus?'focus':''} data-look={model}>
+ {fresh&&<button className="update" onClick={()=>fresh.postMessage('activate')}>{t('New version · tap to refresh','有新版本，点此刷新')}</button>}
  <header><b>Crackly</b><button onClick={()=>language(!zh)}>{zh?'EN':'中文'}</button>
  <button aria-pressed={!mute} onClick={()=>{muted.current=!mute;silence(!mute);if(!mute){void audio?.close();audio=undefined}}}>{mute?t('Muted','静音'):t('Sound on','声音开')}</button>
  <button className="zoom" aria-label={t(focus?'Exit focus':'Focus mode',focus?'退出沉浸':'沉浸模式')} aria-pressed={focus} onClick={()=>immerse(!focus)}>
@@ -160,7 +194,3 @@
  </section></main>
 }
 createRoot(document.getElementById('root')!).render(<App/>)
-
-if(import.meta.env.PROD && 'serviceWorker' in navigator){
- navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(error=>console.warn('Offline mode unavailable',error))
-}
--- a/src/style.css
+++ b/src/style.css
@@ -54,3 +54,10 @@
 nav button:disabled{opacity:.4;cursor:default}
 .actions button{white-space:nowrap}
 .prints p{line-height:1.6;margin:6px}
+@media(orientation:landscape) and (max-height:500px){
+main:not(.focus) section{max-width:760px;display:grid;grid-template-columns:min(76svh,44vw) 1fr;column-gap:20px;align-items:center}
+main:not(.focus) article{grid-column:1;grid-row:1/7;width:100%}
+main:not(.focus) :is(form,small,h1,.hint,.actions,nav,.prints){grid-column:2;margin-block:3px}
+main:not(.focus) nav img{max-width:44px}}
+@media(max-width:374px){header button{min-width:44px}}
+.update{display:block;margin:0 auto 8px;background:var(--ink);color:white}
--- a/src/toy/engine.ts
+++ b/src/toy/engine.ts
@@ -17,6 +17,8 @@
 export interface EngineOptions {
   /** Preview and tests only: disables the internal clock so frames can be stepped. */
   manual?: boolean
+  /** Build this object first instead of `first`. */
+  worry?: Worry
   quality?: 'high' | 'low'
 }
 export interface Engine extends Toy {
@@ -423,7 +425,7 @@
   const onVisible = () => { if (!document.hidden) wake() }
 
   try {
-    use(first)
+    use(first, options.worry)
     resize()
   } catch (error) {
     // Leave no half-built canvas behind: the host falls back to its own toy.
--- a/src/toy/index.ts
+++ b/src/toy/index.ts
@@ -1,7 +1,7 @@
 import type { MountToy } from '../contract'
 import { createToy } from './engine'
 
-export const mountToy: MountToy = (host, flavor, emit) => {
-  const { squeeze, reset, setPrint, dispose } = createToy(host, flavor, emit)
+export const mountToy: MountToy = (host, flavor, emit, worry) => {
+  const { squeeze, reset, setPrint, dispose } = createToy(host, flavor, emit, { worry })
   return { squeeze, reset, setPrint, dispose }
 }
--- a/scripts/sw.js
+++ b/scripts/sw.js
@@ -1,7 +1,8 @@
 self.addEventListener('install',event=>event.waitUntil((async()=>{
   const cache=await caches.open(cacheName)
   await Promise.all(assets.map(async path=>{
-    const response=await fetch(path,{cache:'reload',redirect:'error'})
+    // Many hosts redirect /index.html to /, so ask for the canonical address.
+    const response=await fetch(path==='/index.html'?'/':path,{cache:'reload',redirect:'error'})
     if(!response.ok||response.type!=='basic'||(path!=='/index.html'&&response.headers.get('content-type')?.includes('text/html'))) throw Error(path)
     await cache.put(path,response)
   }))
@@ -21,3 +22,4 @@
     return (await cache.match(path)) || fetch(event.request)
   })())
 })
+self.addEventListener('message',event=>{if(event.data==='activate')void self.skipWaiting()})
```
