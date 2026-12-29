import { PerspectiveCamera, Vector3 } from 'three'
import '@fontsource/fredoka/500.css'
import '@fontsource/fredoka/600.css'
import '@fontsource/fredoka/700.css'
import '@fontsource/gelasio/700.css'
import { recipes, random } from '../src/toy/shapes'
import { objectRecipe } from '../src/objects/models'
import { clamp, cues, FPS, glide, H, linear, mix, pose, prog, samples, spring, TICKS, W, inOut, type Pose } from './timeline'
import { aimCamera, FOV, Take, type Hit, type TakeSpec } from './scenes/toy'
import { Letters } from './scenes/letters'
import { Liquid } from './scenes/liquid'
import { captions, infinity } from './scenes/type'

const query = new URLSearchParams(location.search)
const COUNT = +(query.get('samples') ?? 8), APP = query.get('app') ?? '/app/'
const film = document.querySelector<HTMLCanvasElement>('#film')!, ctx = film.getContext('2d', { willReadFrequently: true })!
const hosts = document.querySelector<HTMLElement>('#hosts')!
const layer = Object.assign(document.createElement('canvas'), { width: W, height: H }), lx = layer.getContext('2d', { willReadFrequently: true })!
const soft = Object.assign(document.createElement('canvas'), { width: W, height: H })
const hits: Hit[] = []
const log = (h: Hit) => { if (!hits.some(o => o.take === h.take && o.event === h.event && Math.abs(o.t - h.t) < 1e-6)) hits.push(h) }

// ---- backgrounds: soft studio gradients in float, so they never band ----------------------------
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const backs = new Map<string, Float32Array>()
function background([a, b]: string[]) {
  const key = a + b
  let out = backs.get(key)
  if (out) return out
  out = new Float32Array(W * H * 3)
  const A = hex(a), B = hex(b)
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = clamp(Math.hypot((x / W - .5) / .86, (y / H - .47) / .78)), e = k * k * (3 - 2 * k)
    for (let c = 0; c < 3; c++) out[o++] = A[c] + (B[c] - A[c]) * e
  }
  backs.set(key, out)
  return out
}

// ---- cast ---------------------------------------------------------------------------------------
const takes = Object.fromEntries(Object.entries(cues.takes).map(([k, s]) => [k, new Take(k, s as TakeSpec, hosts, [W, H], log)]))
let letters: Letters | undefined, liquid: Liquid | undefined
const F = cues.finale
const troupe = F.toys.map((toy, i) => {
  const recipe = toy.toy in recipes ? recipes[toy.toy as 'ice']() : objectRecipe(toy.toy as 'heart')
  // A soft press well below the 0.45 crack threshold, then the engine's own spring settles it.
  const spec: TakeSpec = { toy: toy.toy, from: F.from, seed: 50 + i, at: [.5, .45], warmup: .4, speed: [[0, 1]], press: [[toy.tap - .14, 0], [toy.tap - .12, .05], [toy.tap, .4], [toy.tap + .1, .4], [toy.tap + .11, 0], [toy.again - .2, 0], [toy.again - .18, .05], [toy.again, .3], [toy.again + .01, 0]] }
  return { ...toy, recipe, spec, take: undefined as Take | undefined, area: [0, 0, 0, 0] as [number, number, number, number], origin: new Vector3(toy.at[0], -recipe.floor * toy.scale, toy.at[1]) }
})
const probe = new PerspectiveCamera(), still = { tick: 0, exact: 0, lens: [0, 0] as [number, number], jitter: [0, 0] as [number, number] }
function project(v: Vector3, p: Pose) { aimCamera(probe, p, still, 0, [0, 0, W, H]); probe.updateMatrixWorld(); v.project(probe); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H] }
function dropsFor(t: number) {
  const p = pose(F.camera, t)
  return troupe.map(m => { const [x, y] = project(m.origin.clone(), p); return [x, y, 105 * m.scale / .7, m.pop] })
}

// ---- real app plates (capture-app.mjs) ------------------------------------------------------------
interface Plate { frames: number; from: number; stage: { x: number; y: number; w: number; h: number }; width: number; height: number; top: number; taps: { t: number; x: number; y: number }[] }
let plate: Plate | undefined
const images = new Map<number, Promise<ImageBitmap>>()
const image = (i: number) => { if (!images.has(i)) images.set(i, fetch(`${APP}${String(i).padStart(3, '0')}.png`).then(r => r.blob()).then(createImageBitmap)); return images.get(i)! }

const lin = Float32Array.from({ length: 256 }, (_, i) => i * i)
const acc = new Float32Array(W * H * 3)

/** In slow motion the shutter stays closed for the physics: a shard that lets go inside an open shutter would ghost. */
const calm = (speed: number[][], t: number) => linear(speed, t) < .6

async function draw(t: number) {
  const f = Math.round(t * FPS), base = f * TICKS
  t = f / FPS
  acc.fill(0)
  const set = samples(COUNT)
  const live = Object.entries(cues.takes).filter(([k, s]) => k !== 'strawberry' && t >= s.from && (t < (k === 'limit' ? 4 : k === 'alarm' ? 6.5 : 9)) && t >= (k === 'limit' ? 0 : k === 'alarm' ? 4 : 6.5))
  const inApp = t >= 9 && t < 12, end = t >= 12
  const bg = background(end ? F.background : inApp ? cues.takes.strawberry.background : cues.takes[live[0][0] as 'limit'].background)
  if (end && !letters) letters = new Letters()
  liquid ??= new Liquid()
  let shotApp: ImageBitmap | undefined
  const dive = prog(t, cues.app.dive[0], cues.app.dive[1])
  if (inApp && dive < 1) shotApp = await image(clamp(Math.round((t - plate!.from) * FPS), 0, plate!.frames - 1))

  for (const s of set) {
    const tick = base + s.tick, ts = tick / TICKS / FPS, smooth = (base + s.exact) / TICKS / FPS
    lx.clearRect(0, 0, W, H)
    if (live.length) {
      const [k, spec] = live[0], p = pose(spec.camera, ts)
      takes[k].seek(calm(spec.speed, t) ? base : tick)
      lx.drawImage(takes[k].render(p, s, .035 * p.dist / 5), 0, 0)
    }
    if (shotApp) drawApp(lx, shotApp, ts, dive)
    if (inApp && t >= cues.takes.strawberry.from) {
      const spec = cues.takes.strawberry, take = takes.strawberry
      take.seek(calm(spec.speed, t) ? base : tick)
      // The toy starts exactly on the app's own stage, lifts out of the page and flies into the film camera.
      if (dive > 0) {
        const p = pose(spec.camera, ts), a = inOut(prog(ts, cues.app.dive[0], cues.app.dive[1] + .2)), st = plate!.stage
        // How large the app's square stage is next to the film frame at the same distance.
        const zoom = Math.exp(mix(Math.log(st.h / H * Math.tan(FOV * Math.PI / 360) * Math.hypot(1.55, 6.3) / 1.4), 0, a))
        const cx = mix(st.x + st.w / 2, W / 2, a), cy = mix(st.y + st.h / 2, H / 2, a)
        lx.globalAlpha = clamp((t - cues.app.dive[0]) * FPS / 3)
        lx.drawImage(take.render({ ...p, dist: p.dist / zoom }, s, .03 * a, [W / 2 - cx, H / 2 - cy, W, H]), 0, 0)
        lx.globalAlpha = 1
      }
    }
    if (end) {
      const p = pose(F.camera, ts)
      const place = (m: typeof troupe[number]) => {
        const age = ts - m.pop
        if (age <= 0) return
        const grow = m.scale * spring(age, 2.5, .5)
        const [x, y] = project(m.origin.clone(), pose(F.camera, 13)), r = m.scale * 330
        if (!m.take) { m.area = [Math.round(x - r * 1.25), Math.round(y - r * 1.05), Math.round(r * 3.1), Math.round(r * 2.6)]; m.take = new Take('end-' + m.toy, m.spec, hosts, [m.area[2], m.area[3]], () => {}) }
        m.take.seek(tick)
        lx.drawImage(m.take.render(p, s, .022, m.area, new Vector3(m.origin.x, -m.recipe.floor * grow, m.origin.z), Math.max(.01, grow)), m.area[0], m.area[1])
      }
      troupe.slice(0, 3).forEach(place)
      lx.drawImage(letters!.render(smooth, p, s, .022), 0, 0)
      troupe.slice(3).forEach(place)
    }
    const wet = liquid.render(smooth, dropsFor(smooth))
    if (wet) lx.drawImage(wet, 0, 0)
    const d = lx.getImageData(0, 0, W, H).data
    for (let i = 0, o = 0; i < d.length; i += 4, o += 3) {
      const a = d[i + 3]
      if (a === 0) { acc[o] += bg[o] * bg[o]; acc[o + 1] += bg[o + 1] * bg[o + 1]; acc[o + 2] += bg[o + 2] * bg[o + 2] }
      else if (a === 255) { acc[o] += lin[d[i]]; acc[o + 1] += lin[d[i + 1]]; acc[o + 2] += lin[d[i + 2]] }
      else { const k = a / 255, r = d[i] * k + bg[o] * (1 - k), g = d[i + 1] * k + bg[o + 1] * (1 - k), b = d[i + 2] * k + bg[o + 2] * (1 - k); acc[o] += r * r; acc[o + 1] += g * g; acc[o + 2] += b * b }
    }
  }
  // Average the shutter, then a fine film grain that is strongest in the mid-tones.
  const out = ctx.createImageData(W, H), d = out.data, n = set.length
  const rnd = random(9000 + f), noise = new Float32Array(65536)
  for (let i = 0; i < noise.length; i++) noise[i] = (rnd() + rnd() + rnd() - 1.5) * 4.4
  let seed = (rnd() * 65536) | 0
  for (let i = 0, o = 0, p = 0; o < acc.length; i += 4, o += 3, p++) {
    seed = (seed * 25173 + 13849) & 65535
    const g = noise[seed]
    d[i] = Math.sqrt(acc[o] / n) + g; d[i + 1] = Math.sqrt(acc[o + 1] / n) + g; d[i + 2] = Math.sqrt(acc[o + 2] / n) + g; d[i + 3] = 255
  }
  ctx.putImageData(out, 0, 0)
  if (live[0]?.[0] === 'limit') { const p = pose(cues.takes.limit.camera, t), q = project(new Vector3(0, .02, .1), p); infinity(ctx, t, q[0], q[1], 388 * 3.1 * 5 / p.dist) }
  // Transition liquid passes in front of captions that are leaving.
  captions(ctx, t)
}
function drawApp(c: CanvasRenderingContext2D, img: ImageBitmap, t: number, dive: number) {
  const p = plate!, z = glide(cues.app.zoom, t, 1) * (1 + .06 * dive ** 2), ox = glide(cues.app.zoom, t, 2) * W, oy = glide(cues.app.zoom, t, 3) * H
  // Feather the page's top and bottom into the matching studio backdrop.
  const m = soft.getContext('2d')!
  m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, W, H); m.imageSmoothingQuality = 'high'; m.drawImage(img, 0, p.top, p.width, p.height)
  const g = m.createLinearGradient(0, 0, 0, H), end = Math.min(H, p.top + p.height)
  g.addColorStop(0, '#0000'); g.addColorStop(174 / H, '#0000'); g.addColorStop(184 / H, '#000'); g.addColorStop((end - 36) / H, '#000'); g.addColorStop(end / H, '#0000')
  m.globalCompositeOperation = 'destination-in'; m.fillStyle = g; m.fillRect(0, 0, W, H)
  if (dive > 0) {
    // Hand the toy over to the film camera: clear the stage once the same toy stands on it.
    const { x, y, w, h } = p.stage, k = clamp((t - cues.app.dive[0]) * FPS / 3)
    m.globalCompositeOperation = 'destination-out'
    const r = m.createRadialGradient(x + w / 2, y + h / 2, w * .3, x + w / 2, y + h / 2, w * .56)
    r.addColorStop(0, `rgba(0,0,0,${k})`); r.addColorStop(1, '#0000'); m.fillStyle = r; m.fillRect(x - w * .1, y, w * 1.2, h)
  }
  c.save(); c.globalAlpha = 1 - clamp(dive * 1.5 - .2)
  c.translate(ox, oy); c.scale(z, z); c.translate(-ox, -oy)
  c.drawImage(soft, 0, 0)
  for (const tap of p.taps) {
    const u = t - tap.t + .1
    if (u < 0 || u > .27) continue
    const press = 1 - .22 * Math.exp(-(((u - .1) / .05) ** 2))
    c.globalAlpha = (u < .08 ? u / .08 : 1 - prog(u, .13, .27)) * (1 - dive)
    c.beginPath(); c.arc(tap.x, tap.y, 46 * press, 0, 7); c.fillStyle = 'rgba(77,31,51,.26)'; c.fill(); c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.9)'; c.stroke()
  }
  c.restore()
}

declare global { interface Window { DEMO: object; renderAt: (t: number) => Promise<void>; __ready: boolean; __pixels: () => ArrayBuffer; __hits: () => Hit[]; __send: (url: string) => Promise<void> } }
window.DEMO = { width: W, height: H, fps: FPS, duration: cues.duration }
window.renderAt = draw
window.__hits = () => hits
window.__send = async url => { await fetch(url, { method: 'POST', body: new Uint8Array(ctx.getImageData(0, 0, W, H).data.buffer) }) }
await Promise.all(['500 40px Fredoka', '600 40px Fredoka', '700 40px Fredoka', '700 40px Gelasio'].map(f => document.fonts.load(f)))
plate = await fetch(APP + 'meta.json').then(r => r.ok ? r.json() : undefined).catch(() => undefined)
window.__ready = true
