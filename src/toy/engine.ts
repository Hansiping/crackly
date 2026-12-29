import {
  CanvasTexture, SRGBColorSpace, Group, MathUtils, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
  type DataTexture,
} from 'three'
import {unpack,type Result} from './transfer'
import {objectRecipe} from '../objects/models'
import type { Worry, Flavor, Toy, ToyEvent } from '../contract'
import { buildBody, type Body } from './build'
import { Debris } from './debris'
import { coreSkin, crownSkin, DENTS, shardTexture, shellSkin, softUniforms, type Skin } from './materials'
import { random, recipes, smooth, type Recipe } from './shapes'
import { bakeStudio, lightRig, table } from './studio'

const CRACK = 0.45, BREAK = 0.85
/** Half of the scene that must stay in view: the toy fills about 70 % of the shorter side. */
const FRAME = 1.4

export interface EngineOptions {
  /** Preview and tests only: disables the internal clock so frames can be stepped. */
  manual?: boolean
  /** Build this object first instead of `first`. */
  worry?: Worry
  quality?: 'high' | 'low'
}
export interface Engine extends Toy {
  advance(dt: number): void
  render(): void
  stats(): { fps: number; ratio: number; triangles: number; calls: number; geometries: number; textures: number; loose: number }
}

interface Piece {
  pos: Vector3; vel: Vector3; rot: Quaternion; spin: Vector3
  /** 0 glued, 1 falling, 2 at rest */
  mode: number; delay: number; free: number; crack: number; hold: number; tilt: Vector3; age: number
}
interface Model { recipe: Recipe; body: Body; tex: DataTexture; group: Group; pieces: Piece[]; skins: Skin[]; picker: Mesh; gap: number }

export function createToy(host: HTMLElement, first: Flavor, emit: (event: ToyEvent) => void, options: EngineOptions = {}): Engine {
  const canvas = document.createElement('canvas')
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  } catch (cause) {
    throw new Error('Crackly toy: WebGL 2 is not available on this device', { cause })
  }

  const nav = navigator as Navigator & { deviceMemory?: number }
  const weak = options.quality ? options.quality === 'low' : (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 3
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const detail = weak ? 25 : 38, cells = weak ? 54 : 72
  const ratios = [2, 1.6, 1.3, 1].filter((r, i) => i === 3 || r <= Math.max(1, devicePixelRatio))
  if (weak && ratios.length > 2) ratios.shift()

  const frame = document.createElement('div')
  frame.style.cssText = 'position:relative;width:100%;height:100%;min-height:1px;overflow:hidden;pointer-events:none'
  // Feathered edges: shadows and flying shards dissolve instead of being cut by the canvas.
  const feather = 'linear-gradient(90deg,#0000,#000 7%,#000 93%,#0000),linear-gradient(#0000,#000 5%,#000 92%,#0000)'
  canvas.style.cssText = `position:absolute;inset:0;width:100%;height:100%;display:block;-webkit-mask-image:${feather};-webkit-mask-composite:source-in;mask-image:${feather};mask-composite:intersect`
  canvas.setAttribute('aria-hidden', 'true')
  frame.append(canvas)
  host.append(frame)

  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.setClearAlpha(0)

  const scene = new Scene(), stage = new Group(), camera = new PerspectiveCamera(28, 1, 1, 14)
  scene.add(stage)
  camera.position.set(0, 1.55, 6.3)
  let studio = bakeStudio(renderer)
  scene.environment = studio.texture
  scene.environmentIntensity = 0.62
  const lights = lightRig(scene, weak ? 512 : 1024)
  const ground = table()
  scene.add(ground.pool, ground.cast)
  const soft = softUniforms()
  const crumbs = new Debris(weak ? 50 : 96, false), drops = new Debris(weak ? 12 : 22, true)
  stage.add(crumbs.mesh, drops.mesh)
  const rnd = random((Math.random() * 1e9) | 0)

  // ---- state -------------------------------------------------------------
  let model!: Model
  const cache = new Map<Flavor | Worry, Model>()
  let pressure = 0, down = false, cracked = false, broken = false, disposed = false
  let reach = 0, ooze = 0, open = 0, squash = 0, squashV = 0, clock = 0, yaw = 0, sinceBreak = 9, pop = 0, settle = 0
  const lean = new Vector2(), leanV = new Vector2()
  const target = new Vector3(0, 0, 1), focus = new Vector3(0, 0, 1), push = new Vector3(0, 0, -1)
  const dents = Array.from({ length: DENTS }, () => ({ at: new Vector3(), dir: new Vector3(0, 0, -1), depth: 0, v: 0 }))
  let active = 0
  const ray = new Raycaster(), ndc = new Vector2(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion()

  function make(flavor: Flavor, worry?: Worry, prepared?:Body): Model {
    const recipe = worry ? objectRecipe(worry) : recipes[flavor](), body = prepared ?? buildBody(recipe, detail, cells), tex = shardTexture(cells)
    const group = new Group(), skins: Skin[] = []
    const add = (geometry: Body['core'], skin: Skin, order: number) => {
      const mesh = new Mesh(geometry, skin.surface)
      mesh.customDepthMaterial = skin.depth
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.renderOrder = order
      skins.push(skin); group.add(mesh)
    }
    add(body.core, coreSkin(recipe, soft), 0)
    if (body.crown) add(body.crown, crownSkin(soft), 1)
    add(body.shell, shellSkin(recipe, soft, tex), 2)
    if (recipe.shell.glassy) { const glass = group.children[group.children.length - 1]; glass.castShadow = glass.receiveShadow = false }
    const pieces = body.shards.map((): Piece => ({
      pos: new Vector3(), vel: new Vector3(), rot: new Quaternion(), spin: new Vector3(), mode: 0, delay: -1, free: 0, crack: 0, hold: 0, tilt: new Vector3(), age: 0,
    }))
    const picker = new Mesh(body.pick)
    group.visible = false
    stage.add(group)
    // Clearance under the bare filling, e.g. where the clock stood on its feet.
    body.core.computeBoundingBox()
    const gap = Math.max(0, body.core.boundingBox!.min.y - recipe.floor - 0.01)
    return { recipe, body, tex, group, pieces, skins, picker, gap }
  }

  function clearState() {
    pressure = 0; down = cracked = broken = false
    settle = reach = ooze = open = squash = squashV = pop = 0; sinceBreak = 9
    lean.set(0, 0); leanV.set(0, 0)
    for (const d of dents) { d.depth = d.v = 0; d.at.set(0, 0, 1) }
    const { recipe, body } = model
    model.pieces.forEach((s, i) => {
      const c = body.shards[i]
      s.pos.copy(c.center); s.vel.set(0, 0, 0); s.rot.identity(); s.spin.set(0, 0, 0)
      s.mode = 0; s.delay = -1; s.free = s.crack = s.age = 0
      s.tilt.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.34)
      // How firmly the filling holds on to this shard once the shell gives way.
      const grip = recipe.crown && c.center.y > 0.52 ? 0.85 : c.center.z < -0.25 ? 0.5 : 0.1
      s.hold = rnd() < grip ? 1 : 0
    })
    crumbs.clear(); drops.clear()
  }

  function use(flavor: Flavor, worry?: Worry) {
    const key=worry ?? flavor
    if (model) model.group.visible = false
    let next = cache.get(key)
    if (!next) cache.set(key, (next = make(flavor,worry)))
    model = next
    model.group.visible = true
    const r = model.recipe
    soft.uFloor.value = r.floor; soft.uLumps.value = r.core.lumps
    ground.tint(r.shadow, r.floor)
    crumbs.look(r.crumb, r.shell.glassy); drops.look(r.core.color, false)
    clearState()
    yaw = r.yaw
    stage.rotation.y = yaw
    simulate(0) // Upload the intact pose now, or the first frame after a reset shows the old one.
    pop = 1
  }

  // ---- input -------------------------------------------------------------
  function aim(x: number, y: number) {
    ndc.set(x * 2 - 1, 1 - y * 2)
    stage.updateMatrixWorld(); camera.updateMatrixWorld()
    model.picker.matrixWorld.copy(stage.matrixWorld)
    const drop = soft.uDrop.value
    model.picker.matrixWorld.elements[13] -= drop
    for (let i = 0; i < 9; i++) {
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObject(model.picker, false)[0]
      if (hit) {
        target.copy(stage.worldToLocal(v1.copy(hit.point)))
        target.y += drop
        // Between "away from the finger" and "into the body": feels right at the rim too.
        q1.copy(stage.quaternion).invert()
        push.copy(ray.ray.direction).applyQuaternion(q1).multiplyScalar(0.75).addScaledVector(v2.copy(target).normalize(), -0.65).normalize()
        return
      }
      ndc.multiplyScalar(0.88) // Outside the silhouette: slide in to the nearest edge.
    }
  }

  function loosen(i: number, delay: number) {
    const s = model.pieces[i]
    if (s.mode === 0 && s.delay < 0) s.delay = delay
  }

  function shatter() {
    sinceBreak = 0
    squashV += 2.2
    model.body.shards.forEach((c, i) => {
      const far = c.center.distanceTo(focus)
      if (!model.pieces[i].hold || far < 0.5) loosen(i, Math.pow(far, 1.3) * 0.075 + rnd() * 0.05)
    })
    const n = drops.mesh.count
    for (let i = 0; i < n * 0.55; i++) {
      v1.copy(focus).multiplyScalar(0.95).add(v2.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7))
      drops.spawn(v1, v2.copy(v1).normalize(), 1.1 + rnd() * 1.1, 0.036)
    }
  }

  function squeeze(x: number, y: number, p: number) {
    lastInput=performance.now()
    if (disposed) return
    x = Number.isFinite(x) ? MathUtils.clamp(x, 0, 1) : 0.5
    y = Number.isFinite(y) ? MathUtils.clamp(y, 0, 1) : 0.5
    p = Number.isFinite(p) ? MathUtils.clamp(p, 0, 1) : 0
    if (p > 0) {
      aim(x, y)
      if (!down) {
        // Reuse the shallowest slot so earlier dents keep springing back on their own.
        active = 0
        for (let i = 1; i < DENTS; i++) if (Math.abs(dents[i].depth) < Math.abs(dents[active].depth)) active = i
        dents[active].at.copy(target); dents[active].depth = dents[active].v = 0
        dents[active].dir.copy(push)
        if (!cracked) focus.copy(target)
      }
    }
    const was = down
    pressure = p
    // All state is settled before emitting, so a host may reset or dispose inside a callback.
    const events: ToyEvent[] = []
    if (p > 0 && !was) { down = true; events.push('press') }
    if (p >= CRACK && !cracked) { cracked = true; focus.copy(target); events.push('crack') }
    if (p >= BREAK && !broken) { broken = true; shatter(); events.push('break') }
    if (p === 0 && was) { down = false; events.push('release') }
    wake()
    for (const e of events) emit(e)
  }

  // ---- simulation --------------------------------------------------------
  function simulate(dt: number) {
    clock += dt; sinceBreak += dt
    const { recipe, body, pieces } = model
    soft.uRing.value = recipe.bells && down && !calm && !cracked ? .022*Math.sin(clock*69)*(1-pressure) : 0
    const cur = dents[active]
    if (down) {
      const k = 1 - Math.exp(-dt * 16)
      cur.at.lerp(target, k); cur.dir.lerp(push, k).normalize()
    }
    for (let i = 0; i < DENTS; i++) {
      const d = dents[i], hold = down && i === active
      const goal = !hold ? 0 : broken ? 0.12 + 0.42 * pressure : cracked ? 0.08 + 0.2 * pressure : 0.36 * pressure
      // Release is underdamped: a couple of jelly wobbles for the filling, a quick click back for the shell.
      const stiff = hold ? 260 : broken ? 120 : 420, damp = hold ? 27 : broken ? 6.5 : 22
      d.v += ((goal - d.depth) * stiff - d.v * damp) * dt
      d.depth += d.v * dt
    }
    const goal = down ? (broken ? 0.05 + 0.17 * pressure : 0.14 * pressure) : broken ? 0.03 : 0
    squashV += ((goal + (pop > 0 ? -0.05 * pop : 0) - squash) * 210 - squashV * (down ? 17 : broken ? 6 : 11)) * dt
    squash += squashV * dt
    pop = Math.max(0, pop - dt * 5)
    const amp = down ? pressure * (broken ? 0.075 : 0.03) : 0
    leanV.x += ((cur.dir.x * amp - lean.x) * 150 - leanV.x * (down ? 15 : 5)) * dt
    leanV.y += ((cur.dir.z * amp - lean.y) * 150 - leanV.y * (down ? 15 : 5)) * dt
    lean.addScaledVector(leanV, dt)

    if (cracked) {
      const want = broken ? 4 : 0.62 + smooth(CRACK, BREAK, pressure) * 1.0
      reach += (Math.max(want, reach) - reach) * (1 - Math.exp(-dt * (broken ? 9 : 13)))
    }
    const bulge = !cracked ? 0 : broken ? 0.02 : (0.03 + 0.05 * smooth(CRACK, BREAK, pressure)) * (recipe.thickness / 0.05)
    ooze += (bulge - ooze) * (1 - Math.exp(-dt * (bulge > ooze ? 9 : 1.6)))
    if (broken && settle < 1) settle = Math.min(1, settle + dt * 4.5)
    open += ((broken ? 1 : 0) - open) * (1 - Math.exp(-dt * 7))

    let busy = false
    const data = model.tex.image.data as Float32Array
    // Kneading the filling peels off whatever still clings to it.
    if (broken && down && pressure > 0.3 && sinceBreak > 0.4) for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].mode === 0 && body.shards[i].center.distanceTo(cur.at) < 0.25 + pressure * 0.3) loosen(i, rnd() * 0.08)
    }
    for (let i = 0; i < pieces.length; i++) {
      const s = pieces[i], c = body.shards[i]
      if (s.mode === 0) {
        const near = smooth(reach, reach - 0.55, c.center.distanceTo(focus))
        s.crack = Math.max(s.crack, near)
        const lift = s.crack * (broken ? 0.03 : 0.004 + (0.5 + s.tilt.x * 2.6) * 0.03 * pressure)
        s.pos.copy(c.center).addScaledVector(c.normal, lift)
        s.rot.set(s.tilt.x * s.crack * 0.5, s.tilt.y * s.crack * 0.5, s.tilt.z * s.crack * 0.5, 1).normalize()
        if (s.delay >= 0 && (s.delay -= dt) <= 0) launch(s, i)
      } else if (s.mode === 1) {
        busy = true
        s.age += dt
        s.free = Math.min(1, s.free + dt * 14)
        s.crack = Math.min(1, s.crack + dt * 8)
        s.vel.y -= 9.5 * dt
        s.pos.addScaledVector(s.vel, dt)
        const w = s.spin.length()
        if (w > 1e-3) s.rot.premultiply(q1.setFromAxisAngle(v1.copy(s.spin).divideScalar(w), w * dt))
        // Keep it on the visible part of the table and outside the filling.
        if (s.pos.lengthSq() > 0) {
          const flat = Math.hypot(s.pos.x, s.pos.z) || 1e-4, wall = recipe.bodyRadius(s.pos.y) + 0.06
          if (flat < wall && s.age > 0.1) {
            const nx = s.pos.x / flat, nz = s.pos.z / flat, fix = (wall - flat) * Math.min(1, dt * 16)
            s.pos.x += nx * fix; s.pos.z += nz * fix
            const into = s.vel.x * nx + s.vel.z * nz
            if (into < 0) { s.vel.x -= nx * into * 1.2; s.vel.z -= nz * into * 1.2 }
          }
          const limit = s.pos.y < recipe.floor + 0.55 ? 1.02 : 1.12
          if (flat > limit) {
            const d = Math.exp(-dt * 10), pull = (flat - limit) * dt * 4 / flat
            s.vel.x *= d; s.vel.z *= d
            if (recipe.bodyRadius(s.pos.y) < 0.9) { s.pos.x -= s.pos.x * pull; s.pos.z -= s.pos.z * pull }
          }
        }
        v2.copy(c.normal).applyQuaternion(s.rot)
        const rest = recipe.floor + 0.03 + c.radius * 0.8 * Math.sqrt(Math.max(0, 1 - v2.y * v2.y))
        if (s.pos.y < rest) {
          s.pos.y += (rest - s.pos.y) * Math.min(1, dt * 40)
          const hit = -s.vel.y
          if (hit > 0) {
            s.vel.y = hit > 0.9 ? hit * 0.24 : 0
            if (hit > 1.6 && rnd() < 0.7) crumbs.spawn(s.pos, v3.set(0, 0.5, 0), 0.8, 0.018)
          }
          const drag = Math.exp(-dt * 8)
          s.vel.x *= drag; s.vel.z *= drag; s.spin.multiplyScalar(drag)
          // Topple onto the nearest flat side.
          const up = v2.y >= -0.7 ? 1 : -1 // glaze side up whenever it plausibly can
          v1.set(-v2.z * up, 0, v2.x * up)
          const angle = Math.atan2(v1.length(), v2.y * up)
          if (angle > 0.02) s.rot.premultiply(q1.setFromAxisAngle(v1.normalize(), Math.min(angle, dt * (2 + 7 * angle))))
          else if (s.vel.lengthSq() < 0.004 && s.age > 0.6) s.mode = 2
        }
        if (s.age > 6) s.mode = 2
      }
      if (s.delay >= 0) busy = true
      const o = i * 16
      data[o] = s.pos.x; data[o + 1] = s.pos.y; data[o + 2] = s.pos.z; data[o + 3] = s.free
      data[o + 4] = s.rot.x; data[o + 5] = s.rot.y; data[o + 6] = s.rot.z; data[o + 7] = s.rot.w
      data[o + 8] = c.center.x; data[o + 9] = c.center.y; data[o + 10] = c.center.z; data[o + 11] = 1 - s.crack * (broken ? 0.045 : 0.012 + 0.026 * pressure)
      data[o + 12] = s.crack
    }
    if (crumbs.step(dt, recipe.floor, recipe.bodyRadius)) busy = true
    if (drops.step(dt, recipe.floor, recipe.bodyRadius)) busy = true

    // A lazy turn while idle shows off the glaze. It holds still under the finger.
    if (!down && !calm && !busy) yaw += (recipe.yaw + Math.sin(clock * 0.55) * 0.13 - yaw) * (1 - Math.exp(-dt * 1.4))
    stage.rotation.y = yaw
    return busy
  }

  function launch(s: Piece, i: number) {
    const c = model.body.shards[i], late = sinceBreak > 0.6
    s.mode = 1; s.delay = -1; s.age = 0
    const speed = late ? 0.7 + rnd() * 0.5 : 1.15 + rnd() * 1.25
    s.vel.copy(c.normal).multiplyScalar(speed)
    s.vel.y += late ? 0.5 : 0.7 + rnd() * 1.1
    v1.set(0, 0, 1).applyAxisAngle(v2.set(0, 1, 0), -yaw)
    s.vel.addScaledVector(v1, 0.35 * rnd())
    s.spin.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(late ? 5 : 8)
    s.pos.addScaledVector(c.normal, 0.05)
    s.pos.y -= model.gap * settle * settle
    const n = weak ? 1 : 2
    for (let k = 0; k < n; k++) crumbs.spawn(v3.copy(s.pos).addScaledVector(v2.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), c.radius), c.normal, 1 + rnd(), 0.024)
  }

  function sync() {
    for (let i = 0; i < DENTS; i++) {
      const d = dents[i]
      soft.uDent.value[i].set(d.at.x, d.at.y, d.at.z, d.depth)
      soft.uPush.value[i].copy(d.dir)
    }
    soft.uSquash.value = squash; soft.uLean.value.copy(lean); soft.uFocus.value.copy(focus)
    soft.uReach.value = reach; soft.uOoze.value = ooze; soft.uOpen.value = open
    soft.uDrop.value = model.gap * settle * settle
    model.tex.needsUpdate = true
    ground.pool.scale.setScalar((model.recipe.crown ? 2.0 : 2.75) * (1 + squash * 0.9))
  }

  function render() {
    if (disposed) return
    sync()
    renderer.render(scene, camera)
  }

  // ---- clock and adaptive quality ----------------------------------------
  let raf = 0, last = 0, tier = 0, cost = 16, frames = 0, onScreen = true, lost = false, quiet = 0, warm = 0
  let lastInput=-Infinity
  function wake() {
    quiet = 0
    if (options.manual || raf || disposed || lost || !onScreen || document.hidden) return
    last = 0
    raf = requestAnimationFrame(loop)
  }
  function loop(now: number) {
    raf = 0
    if (disposed || lost || !onScreen || document.hidden) return
    raf = requestAnimationFrame(loop)
    if (!last) last = now - 16
    const gap = now - last
    const resting = !down && quiet > 1.5
    // Idle sway only needs half the frames; the rest is battery.
    if (resting && gap < 30) return
    last = now
    advance(Math.min(0.05, gap / 1000), now)
    render()
    if (!resting && gap < 250) {
      cost += (gap - cost) * 0.06
      if (++frames > 50 && cost > 23 && tier < ratios.length) {
        tier++; frames = 0; cost = 16
        if (tier < ratios.length) resize()
        else { renderer.shadowMap.autoUpdate = false; lights.key.castShadow = false; ground.cast.visible = false }
      }
    }
    if (calm && resting && raf) { cancelAnimationFrame(raf); raf = 0 }
  }
  function advance(dt: number, _now = 0) {
    const n = Math.max(1, Math.ceil(dt / 0.0085))
    let busy = false
    for (let i = 0; i < n; i++) busy = simulate(dt / n) || busy
    quiet = busy || down ? 0 : quiet + dt
  }

  function resize() {
    const w = frame.clientWidth, h = frame.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(ratios[Math.min(tier, ratios.length - 1)], Math.max(1, devicePixelRatio)))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const distance = camera.position.length()
    camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.max(FRAME, FRAME / camera.aspect) / distance))
    camera.lookAt(0, 0.03, 0)
    camera.updateProjectionMatrix()
    if (!raf) render()
    wake()
  }
  const sizes = new ResizeObserver(resize)
  const seen = new IntersectionObserver(list => { onScreen = list[list.length - 1].isIntersecting; if (onScreen) wake() })
  const onLost = (e: Event) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0 }
  const onRestored = () => { lost = false; studio.dispose(); studio = bakeStudio(renderer); scene.environment = studio.texture; wake() }
  const onVisible = () => { if (!document.hidden) wake() }

  // Simulation time is capped on slow devices. Use wall time for idle work.
  let worker: Worker | undefined, fallback = false
  if (!options.manual) {
    const order: (Flavor | Worry)[] = ['limit','heart','alarm','strawberry','chocolate','ice']
    function install(key:Flavor|Worry, data?:Result['data']){
      if(disposed || cache.has(key))return // A tap can win the race.
      const body=data && unpack(data)
      const object=key==='limit'||key==='heart'||key==='alarm'
      cache.set(key,object?make('strawberry',key,body):make(key,undefined,body))
    }
    function failed(){
      worker?.terminate()
      worker=undefined
      fallback=true
      if(!disposed)warm=window.setTimeout(prepare,900)
    }
    function prepare(){
      if(disposed)return
      const key=order.find(k=>k!==(options.worry??first)&&!cache.has(k))
      if(!key){worker?.terminate();worker=undefined;return}
      if(document.hidden||!onScreen||down||lost||performance.now()-lastInput<800){
        warm=window.setTimeout(prepare,400)
        return
      }
      if(fallback){
        install(key)
        warm=window.setTimeout(prepare,900)
        return
      }
      try{
        if(!worker){
          worker=new Worker(new URL('./prebuild.worker.ts',import.meta.url),{type:'module'})
          worker.onerror=worker.onmessageerror=failed
          worker.onmessage=({data:{key,data}}:MessageEvent<Result>)=>{
            if(disposed)return
            install(key,data)
            warm=window.setTimeout(prepare,80)
          }
        }
        worker.postMessage({key,detail,cells})
      }catch{failed()}
    }
    prepare()
  }

  try {
    use(first, options.worry)
    resize()
  } catch (error) {
    // Leave no half-built canvas behind: the host falls back to its own toy.
    dispose()
    throw error
  }
  sizes.observe(frame)
  if (!options.manual) seen.observe(frame)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVisible)
  wake()
  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf); clearTimeout(warm)
    worker?.terminate()
    sizes.disconnect(); seen.disconnect()
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    document.removeEventListener('visibilitychange', onVisible)
    for (const m of cache.values()) { m.body.dispose(); m.tex.dispose(); for (const s of m.skins) { s.surface.dispose(); s.depth.dispose() } }
    soft.uPrint.value?.dispose()
    cache.clear()
    crumbs.dispose(); drops.dispose(); lights.dispose(); ground.dispose(); studio.dispose()
    renderer.dispose()
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    frame.remove()
  }

  return {
    squeeze,
    reset(flavor,worry) { if (disposed) return; lastInput=performance.now(); use(flavor,worry); if(options.manual) render(); else wake() },
    dispose,
    setPrint(image) {
      if (disposed) return
      soft.uPrint.value?.dispose()
      const texture = image ? new CanvasTexture(image) : null
      if (texture) texture.colorSpace = SRGBColorSpace
      soft.uPrint.value = texture
      soft.uPrinted.value = !!texture
      wake()
    },
    advance, render,
    stats: () => ({
      fps: Math.round(1000 / cost), ratio: renderer.getPixelRatio(), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, loose: model.pieces.filter(p => p.mode).length,
    }),
  }
}
