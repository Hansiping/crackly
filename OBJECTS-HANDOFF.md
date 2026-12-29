# 第二轮交接：双铃闹钟与水晶爱心

## 1. 本轮完成

**闹钟**（`src/objects/alarm.ts`）
- 钟身改为旋转曲面：微凸玻璃 → 凸起黄铜表圈 → 圆润珐琅外壳。以前是椭球加平面贴图。
- 整体微微后仰，表盘正对镜头，脚更接近桌面。
- 表盘按 1024 分辨率重绘：无衬线粗体数字、60 格刻度、带投影和高光的指针、红色秒针、玻璃内阴影和反光。
- 时间仍为 7:00，另加指向 7 的红色闹铃标记。图案印在外壳上，会随碎片一起裂开。
- 闹铃逻辑未动。

**爱心**（`src/objects/heart.ts`）
- 用贝塞尔曲线重做轮廓，只存半边再镜像，左右严格对称。
- 横截面从中心的椭圆过渡到边缘的心形，正面不再有贯穿的硬折痕；凹口和尖角平滑过渡。
- 外壳改为浅色透亮，内芯为更深的粉色，形成一圈清晰的水晶边。
- 只在建模时计算，没有增加着色器开销。
- 试过宝石切面，但引擎网格不沿棱线走，边缘成锯齿，已放弃。

## 2. 修改的文件

`src/objects/alarm.ts`、`src/objects/heart.ts`、`OBJECTS-HANDOFF.md`。公共文件、测试、依赖均未改动。

## 3. 测试结果

环境为无界面 Chromium 软件渲染，不是真机。

| 项目 | 结果 |
|---|---|
| `npm run build` | 通过 |
| `node --test tests/worries.mjs` | 3 / 3 通过 |
| 390×844、360×740、1280×800 | 无横向滚动，无控制台错误 |
| 轻按 | 不破壳、不计数 |
| 长按破壳 | 计数只加 1，继续揉不再加 |
| 连续复原 20 次（两款） | 计数不变，只有 1 个画布 |
| 六款连续切换 18 次 | 只有 1 个画布，无错误 |
| 完整、轻按、开裂、碎裂、回弹 | 两款均截图目视检查 |
| 高低两档画质 | 完整状态均已截图检查 |
| 模型最低点 | 闹钟 -0.943（桌面 -1）、爱心 -1.144（桌面 -1.18），未穿地 |
| 模型生成耗时（该环境 CPU） | 低配约 130–180 ms，高配约 330–390 ms |

**未测**：iPhone / Android 真机的帧率、发热和手感；Safari、Firefox；静音和音效听感；按压时来电或切后台。

## 4. 已知问题

以下在现有接口内无法解决，第 5 节的补丁处理了前四项：
- 铃铛和脚只有 9×7 段，近看有棱角，且被草莓籽的收尖公式压成柠檬形。
- 闹钟破壳后脚碎了，内芯仍停在原高度，看起来悬空。
- 闹钟内芯凹陷处偏青灰色，因为 `core.deep` 固定取外壳颜色。
- 爱心没有内部闪粉。

补丁也不处理的：
- 碎片之间没有碰撞，堆叠处会互相穿插；飞散中的碎片也可能短暂穿过内芯。
- 爱心中下部在特定反光角度仍能看到很淡的中线。
- 水晶是近似半透明，没有真实折射。

## 5. 需要 Codex 配合

下面的补丁已在临时副本中应用并通过同样的构建和三种尺寸流程测试，请你审阅后决定是否合入。它修改了 `models.ts` 和 `src/toy/`，所以我没有提交到分支代码里。

1. `build.ts`：铃铛和脚用 28×18 段球体，不收尖。草莓籽不受影响。
2. `engine.ts` + `materials.ts`：新增 `uDrop`，破壳后内芯约 0.2 秒内落到桌面，按压定位和后续脱落的碎片同步下移。对六款都生效，草莓、巧克力、冰晶已目视检查；额度卡只跑了切换，请重点看一下。
3. `models.ts`：`Design` 新增可选的 `deep`、`glitter`；铃铛略缩小、颜色更金。
4. `materials.ts`：内芯闪粉，按格子哈希计算，无贴图、无额外绘制。`glitter` 为 0 的款式会跳过。

保存为 `objects.patch` 后执行 `git apply objects.patch`：

```diff
diff --git a/src/objects/alarm.ts b/src/objects/alarm.ts
index 0a83061..ad410c9 100644
--- a/src/objects/alarm.ts
+++ b/src/objects/alarm.ts
@@ -129,7 +129,7 @@ function drawClock(ctx:CanvasRenderingContext2D){
 }
 
 export const alarm:Design={
-  half:HALF,power:2,color:'#2fb9b2',edge:'#0f6d74',filling:'#ffeec2',
+  half:HALF,power:2,color:'#2fb9b2',edge:'#0f6d74',filling:'#ffeec2',deep:'#ffb765',
   shape(p){
     const c=Math.cos(LEAN),s=Math.sin(LEAN),x=p.x/HALF[0],up=p.y/HALF[1],out=p.z/HALF[2]
     // Undo the lean first: bells and feet stay upright and every normal keeps facing outwards.
diff --git a/src/objects/heart.ts b/src/objects/heart.ts
index c5ec90d..ac7534a 100644
--- a/src/objects/heart.ts
+++ b/src/objects/heart.ts
@@ -56,7 +56,7 @@ function body(x:number,y:number,z:number):P{
 }
 
 export const heart:Design={
-  half:HALF,power:2,color:'#ffc4da',edge:'#ff6ea3',filling:'#ff4f8b',
+  half:HALF,power:2,color:'#ffc4da',edge:'#ff6ea3',filling:'#ff4f8b',deep:'#ff2f74',glitter:.9,
   shape(p){
     const x=p.x/HALF[0],y=p.y/HALF[1],z=p.z/HALF[2],q=body(x,y,z)
     p.x=q[0];p.y=q[1];p.z=q[2]
diff --git a/src/objects/models.ts b/src/objects/models.ts
index c57ea29..68ee545 100644
--- a/src/objects/models.ts
+++ b/src/objects/models.ts
@@ -11,6 +11,10 @@ export interface Design {
   color:string
   edge:string
   filling:string
+  /** Tint of dents and swirls in the filling. Defaults to `color`. */
+  deep?:string
+  /** Sparkle inside the filling, 0 to 1. */
+  glitter?:number
   shape?:(p:Vector3)=>void
   draw:(ctx:CanvasRenderingContext2D)=>void
 }
@@ -22,7 +26,7 @@ function clockParts():Recipe['studs'] {
   }
   for(const sign of [-1,1]){
     part(sign*.59,.81,.075,.075,.19,.025,'#a87545')
-    part(sign*.59,.81,.32,.32,.162,.17,'#e8a453')
+    part(sign*.59,.81,.265,.265,.15,.19,'#ffb52e')
     part(sign*.59,.81,.066,.066,.055,.33,'#6a4640')
     part(sign*.48,-.88,.106,.106,.195,.1,'#224451')
   }
@@ -54,6 +58,6 @@ export function objectRecipe(key:Worry):Recipe{
     paint(_,p,out){return out.copy(edge).lerp(face,Math.min(1,Math.max(0,p.z/z+.32)))},
     shadow:key==='heart'?new Color('#9a3357'):base.shadow,wall:edge,inner:face,crumb:face,bodyRadius:()=>w,
     shell:{...base.shell,...(key==='limit'?{clearcoat:.04,roughness:.82}:{}),rim:face.clone().multiplyScalar(.12),crack:edge},
-    core:{...base.core,color:new Color(spec.filling),deep:key==='limit'?new Color('#00ad70'):face,rim:new Color('#fff6da').multiplyScalar(.28)},
+    core:{...base.core,color:new Color(spec.filling),glitter:spec.glitter,deep:key==='limit'?new Color('#00ad70'):new Color(spec.deep??spec.color),rim:new Color('#fff6da').multiplyScalar(.28)},
   }
 }
diff --git a/src/toy/build.ts b/src/toy/build.ts
index f91771e..0692bb4 100644
--- a/src/toy/build.ts
+++ b/src/toy/build.ts
@@ -175,7 +175,7 @@ export function buildBody(recipe: Recipe, detail: number, cells: number): Body {
   }
 
   // Studs. The fracture lives in the un-bent domain, so invert bend() with a few fixed point steps.
-  const roundStud = new SphereGeometry(1, 9, 7), hardStud = new OctahedronGeometry(1, 0)
+  const roundStud = new SphereGeometry(1, 9, 7), partStud = new SphereGeometry(1, 28, 18), hardStud = new OctahedronGeometry(1, 0)
   const m4 = new Matrix4(), quat = new Quaternion(), up = new Vector3(), side = new Vector3(), v = new Vector3()
   for (const stud of recipe.studs) {
     q.copy(stud.dir)
@@ -190,11 +190,12 @@ export function buildBody(recipe: Recipe, detail: number, cells: number): Body {
     up.normalize(); side.crossVectors(up, n)
     if (!stud.round) { const s = Math.sin(p.x * 91), c = Math.cos(p.x * 91); v.copy(side); side.multiplyScalar(c).addScaledVector(up, s); up.multiplyScalar(c).addScaledVector(v, -s) }
     quat.setFromRotationMatrix(m4.makeBasis(side, up, n))
-    const g = stud.round ? roundStud : hardStud
+    const part = stud.round && Math.max(stud.size.x, stud.size.y) > 0.06 // bells and feet, not seeds
+    const g = part ? partStud : stud.round ? roundStud : hardStud
     const gp = g.getAttribute('position'), gn = g.getAttribute('normal'), base = pos.length / 3
     for (let k = 0; k < gp.count; k++) {
       v.fromBufferAttribute(gp, k)
-      if (stud.round) { const taper = 1 - 0.38 * smooth(-0.2, 1, v.y); v.x *= taper; v.z *= taper }
+      if (stud.round && !part) { const taper = 1 - 0.38 * smooth(-0.2, 1, v.y); v.x *= taper; v.z *= taper }
       v.multiply(stud.size).applyQuaternion(quat).add(p)
       ea.fromBufferAttribute(gn, k).divide(stud.size).normalize().applyQuaternion(quat)
       vert(v.x, v.y, v.z, ea.x, ea.y, ea.z, stud.color.r, stud.color.g, stud.color.b, cell, 1, 1, 2)
@@ -202,7 +203,7 @@ export function buildBody(recipe: Recipe, detail: number, cells: number): Body {
     if (g.index) for (let k = 0; k < g.index.count; k++) index.push(base + g.index.getX(k))
     else for (let k = 0; k < gp.count; k++) index.push(base + k)
   }
-  roundStud.dispose(); hardStud.dispose()
+  roundStud.dispose(); partStud.dispose(); hardStud.dispose()
 
   const shell = new BufferGeometry()
   shell.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
diff --git a/src/toy/engine.ts b/src/toy/engine.ts
index 953a09f..b49760d 100644
--- a/src/toy/engine.ts
+++ b/src/toy/engine.ts
@@ -30,7 +30,7 @@ interface Piece {
   /** 0 glued, 1 falling, 2 at rest */
   mode: number; delay: number; free: number; crack: number; hold: number; tilt: Vector3; age: number
 }
-interface Model { recipe: Recipe; body: Body; tex: DataTexture; group: Group; pieces: Piece[]; skins: Skin[]; picker: Mesh }
+interface Model { recipe: Recipe; body: Body; tex: DataTexture; group: Group; pieces: Piece[]; skins: Skin[]; picker: Mesh; gap: number }
 
 export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEvent) => void, options: EngineOptions = {}): Engine {
   const canvas = document.createElement('canvas')
@@ -81,7 +81,7 @@ export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEve
   let model!: Model
   const cache = new Map<Flavor | Worry, Model>()
   let pressure = 0, down = false, cracked = false, broken = false, disposed = false
-  let reach = 0, ooze = 0, open = 0, squash = 0, squashV = 0, clock = 0, yaw = 0, sinceBreak = 9, pop = 0
+  let reach = 0, ooze = 0, open = 0, squash = 0, squashV = 0, clock = 0, yaw = 0, sinceBreak = 9, pop = 0, settle = 0
   const lean = new Vector2(), leanV = new Vector2()
   const target = new Vector3(0, 0, 1), focus = new Vector3(0, 0, 1), push = new Vector3(0, 0, -1)
   const dents = Array.from({ length: DENTS }, () => ({ at: new Vector3(), dir: new Vector3(0, 0, -1), depth: 0, v: 0 }))
@@ -109,12 +109,15 @@ export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEve
     const picker = new Mesh(body.pick)
     group.visible = false
     stage.add(group)
-    return { recipe, body, tex, group, pieces, skins, picker }
+    // Clearance under the bare filling, e.g. where the clock stood on its feet.
+    body.core.computeBoundingBox()
+    const gap = Math.max(0, body.core.boundingBox!.min.y - recipe.floor - 0.01)
+    return { recipe, body, tex, group, pieces, skins, picker, gap }
   }
 
   function clearState() {
     pressure = 0; down = cracked = broken = false
-    reach = ooze = open = squash = squashV = pop = 0; sinceBreak = 9
+    settle = reach = ooze = open = squash = squashV = pop = 0; sinceBreak = 9
     lean.set(0, 0); leanV.set(0, 0)
     for (const d of dents) { d.depth = d.v = 0; d.at.set(0, 0, 1) }
     const { recipe, body } = model
@@ -153,11 +156,14 @@ export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEve
     ndc.set(x * 2 - 1, 1 - y * 2)
     stage.updateMatrixWorld(); camera.updateMatrixWorld()
     model.picker.matrixWorld.copy(stage.matrixWorld)
+    const drop = soft.uDrop.value
+    model.picker.matrixWorld.elements[13] -= drop
     for (let i = 0; i < 9; i++) {
       ray.setFromCamera(ndc, camera)
       const hit = ray.intersectObject(model.picker, false)[0]
       if (hit) {
         target.copy(stage.worldToLocal(v1.copy(hit.point)))
+        target.y += drop
         // Between "away from the finger" and "into the body": feels right at the rim too.
         q1.copy(stage.quaternion).invert()
         push.copy(ray.ray.direction).applyQuaternion(q1).multiplyScalar(0.75).addScaledVector(v2.copy(target).normalize(), -0.65).normalize()
@@ -247,6 +253,7 @@ export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEve
     }
     const bulge = !cracked ? 0 : broken ? 0.02 : (0.03 + 0.05 * smooth(CRACK, BREAK, pressure)) * (recipe.thickness / 0.05)
     ooze += (bulge - ooze) * (1 - Math.exp(-dt * (bulge > ooze ? 9 : 1.6)))
+    if (broken && settle < 1) settle = Math.min(1, settle + dt * 4.5)
     open += ((broken ? 1 : 0) - open) * (1 - Math.exp(-dt * 7))
 
     let busy = false
@@ -335,6 +342,7 @@ export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEve
     s.vel.addScaledVector(v1, 0.35 * rnd())
     s.spin.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(late ? 5 : 8)
     s.pos.addScaledVector(c.normal, 0.05)
+    s.pos.y -= model.gap * settle * settle
     const n = weak ? 1 : 2
     for (let k = 0; k < n; k++) crumbs.spawn(v3.copy(s.pos).addScaledVector(v2.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), c.radius), c.normal, 1 + rnd(), 0.024)
   }
@@ -347,6 +355,7 @@ export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEve
     }
     soft.uSquash.value = squash; soft.uLean.value.copy(lean); soft.uFocus.value.copy(focus)
     soft.uReach.value = reach; soft.uOoze.value = ooze; soft.uOpen.value = open
+    soft.uDrop.value = model.gap * settle * settle
     model.tex.needsUpdate = true
     ground.pool.scale.setScalar((model.recipe.crown ? 2.0 : 2.75) * (1 + squash * 0.9))
   }
diff --git a/src/toy/materials.ts b/src/toy/materials.ts
index 29bcfd0..229d095 100644
--- a/src/toy/materials.ts
+++ b/src/toy/materials.ts
@@ -11,6 +11,7 @@ export function softUniforms() {
   return {
     uPrint: { value: null as CanvasTexture | null },
     uRing: {value:0},
+    uDrop: { value: 0 },
     uPrinted: { value: false },
     uDent: { value: Array.from({ length: DENTS }, () => new Vector4()) },
     uPush: { value: Array.from({ length: DENTS }, () => new Vector3(0, 0, -1)) },
@@ -29,7 +30,7 @@ export type Soft = ReturnType<typeof softUniforms>
 const soft = /* glsl */ `
 uniform vec4 uDent[${DENTS}];
 uniform vec3 uPush[${DENTS}];
-uniform float uSquash, uFloor;
+uniform float uSquash, uFloor, uDrop;
 uniform vec2 uLean;
 vec3 squish(vec3 p){
   vec3 q = p;
@@ -40,6 +41,7 @@ vec3 squish(vec3 p){
     float w = uDent[i].w;
     q += uPush[i] * w * exp(-r) + away * w * .3 * r * exp(-r * .72);
   }
+  q.y -= uDrop;
   float h = max(0., q.y - uFloor);
   float belly = h * max(0., 2.1 - h);
   q.xz *= 1. + uSquash * (.3 + .38 * belly);
@@ -187,8 +189,8 @@ export function coreSkin(recipe: Recipe, shared: Soft): Skin {
   const material = new MeshPhysicalMaterial({ color: c.color, roughness: c.roughness, clearcoat: c.clearcoat, clearcoatRoughness: 0.16, envMapIntensity: c.env })
   return pair(material, {
     key: 'core', vertex: coreVertex,
-    uniforms: { ...shared, uDeep: { value: c.deep }, uRim: { value: c.rim }, uGlow: { value: c.glow } },
-    head: 'varying float vHollow; varying float vDepth; varying vec3 vRest; uniform vec3 uDeep, uRim; uniform float uGlow;',
+    uniforms: { ...shared, uDeep: { value: c.deep }, uRim: { value: c.rim }, uGlow: { value: c.glow }, uGlitter: { value: c.glitter ?? 0 } },
+    head: 'varying float vHollow; varying float vDepth; varying vec3 vRest; uniform vec3 uDeep, uRim; uniform float uGlow, uGlitter;',
     color: `
       float swirl = sin(vRest.y * 8. + sin(vRest.x * 5. + vRest.z * 3.) * 1.8 + vRest.x * 3.);
       diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, .22 * smoothstep(.35, 1., swirl) * (1. - smoothstep(0., .03, vDepth)));
@@ -196,7 +198,15 @@ export function coreSkin(recipe: Recipe, shared: Soft): Skin {
       diffuseColor.rgb *= mix(vec3(1.), uDeep, saturate(vHollow * 1.35));`,
     // Cheap translucency: light leaks through thin edges and fills the shaded side.
     light: `${fresnel}
-      outgoingLight += uRim * pow(1. - facing, 2.2) + mix(uDeep, diffuseColor.rgb, facing) * uGlow;`,
+      outgoingLight += uRim * pow(1. - facing, 2.2) + mix(uDeep, diffuseColor.rgb, facing) * uGlow;
+      if (uGlitter > 0.) {
+        // One flake per cell, each catching the light at its own angle.
+        vec3 g = vRest * 21., cell = floor(g);
+        vec3 h = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
+        float flake = 1. - smoothstep(.06, .27, distance(fract(g), .25 + h * .5));
+        float glint = pow(.5 + .5 * sin(h.x * 40. + dot(normal, vec3(17., 13., 9.))), 6.);
+        outgoingLight += vec3(1., .9, .94) * flake * step(.45, h.y) * (.2 + 1.5 * glint) * uGlitter;
+      }`,
   })
 }
 
diff --git a/src/toy/shapes.ts b/src/toy/shapes.ts
index 782f466..ff155f1 100644
--- a/src/toy/shapes.ts
+++ b/src/toy/shapes.ts
@@ -17,7 +17,7 @@ export interface Recipe {
   wall: Color
   inner: Color
   shell: { roughness: number; clearcoat: number; clearcoatRoughness: number; rim: Color; crack: Color; glassy: boolean; env: number }
-  core: { color: Color; deep: Color; rim: Color; roughness: number; clearcoat: number; env: number; lumps: number; glow: number }
+  core: { color: Color; deep: Color; rim: Color; roughness: number; clearcoat: number; env: number; lumps: number; glow: number; glitter?: number }
   crumb: Color
   shadow: Color
   bells?: boolean
```

## 6. 下一步视觉建议

1. **真实折射**：不建议用 three 的 `transmission`，它要多渲染一遍场景，手机负担大。可在外壳片元里按法线偏移采样环境贴图，涉及 `materials.ts` 的 glassy 分支。
2. **宝石切面**：需要 `build.ts` 支持沿棱线切分网格，工作量较大，可做成单独的"钻石爱心"款。
3. **金属铃铛**：给零件加 `aTag.w = 3` 类型，在片元里提高金属度，涉及 `build.ts` 和 `materials.ts`。
4. **液体流动**：内芯加随 `uLean` 偏移的第二层纹理，比真实流体便宜得多。
