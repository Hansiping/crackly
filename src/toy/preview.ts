import type { Flavor, Toy, ToyEvent } from '../contract'
import { mountToy } from './index'
import { createToy, type Engine } from './engine'
import { createToySounds } from './sound'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const host = $('stage'), slider = $<HTMLInputElement>('force'), log = $('log'), meter = $('meter')
const params = new URLSearchParams(location.search)
let flavor = (params.get('flavor') ?? 'strawberry') as Flavor
let x = 0.5, y = 0.52
const counts: Record<ToyEvent, number> = { press: 0, crack: 0, break: 0, release: 0 }
const sounds = createToySounds(flavor)
let audio: AudioContext | undefined
addEventListener('pointerdown', () => { audio ??= new AudioContext(); void audio.resume() }, true)
function emit(e: ToyEvent) {
  sounds.play(audio, e)
  counts[e]++
  const row = document.createElement('li')
  row.textContent = `${new Date().toLocaleTimeString()}  ${e}  ×${counts[e]}`
  log.prepend(row)
  while (log.childElementCount > 40) log.lastElementChild!.remove()
}

let toy: Toy
try {
  toy = params.has('manual') ? createToy(host, flavor, emit, { manual: true, quality: params.get('manual') === 'low' ? 'low' : 'high' }) : createToy(host, flavor, emit)
} catch (error) {
  host.textContent = String(error)
  throw error
}

const force = (p: number) => { slider.value = String(p); toy.squeeze(x, y, p) }
slider.oninput = () => force(Number(slider.value))
$('release').onclick = () => force(0)
$('reset').onclick = () => { slider.value = '0'; toy.reset(flavor); sounds.reset(flavor) }
document.querySelectorAll<HTMLButtonElement>('[data-flavor]').forEach(b => {
  b.onclick = () => { flavor = b.dataset.flavor as Flavor; slider.value = '0'; toy.reset(flavor); sounds.reset(flavor); mark() }
})
function mark() { document.querySelectorAll<HTMLButtonElement>('[data-flavor]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.flavor === flavor))) }
mark()

// Same press curve as the app: 900 ms to full force plus up to 0.25 from dragging.
let id = -1, start = 0, ax = 0, ay = 0, raf = 0
const place = (e: PointerEvent) => { const r = host.getBoundingClientRect(); x = (e.clientX - r.left) / r.width; y = (e.clientY - r.top) / r.height }
const tick = () => { force(Math.min(1, Math.max(0.01, (performance.now() - start) / 900 + Math.min(0.25, Math.hypot(x - ax, y - ay))))); raf = requestAnimationFrame(tick) }
const stop = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; cancelAnimationFrame(raf); force(0) }
host.onpointerdown = e => { if (id !== -1) return; id = e.pointerId; host.setPointerCapture(id); place(e); ax = x; ay = y; start = performance.now(); tick() }
host.onpointermove = e => { if (e.pointerId === id) place(e) }
host.onpointerup = host.onpointercancel = host.onlostpointercapture = stop

function check(name: string, ok: boolean, detail: string) {
  const row = document.createElement('li'); row.className = ok ? 'ok' : 'bad'; row.textContent = `${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`; log.prepend(row)
  return { name, ok, detail }
}
/** Contract checks, also run by hand from the button. */
function selfTest() {
  const box = document.createElement('div'); box.style.cssText = 'width:120px;height:120px;position:fixed;left:-200px;top:0'; document.body.append(box)
  const seen: ToyEvent[] = [], out = []
  let t = mountToy(box, 'strawberry', e => seen.push(e))
  const run = (list: number[]) => { seen.length = 0; list.forEach(p => t.squeeze(0.5, 0.5, p)); return seen.join(',') }
  const want = 'press,crack,break,release,press,release', sequence = [0, 0.2, 0.9, 1, 0, 1, 0]
  let got = run(sequence); out.push(check('sequence', got === want, got))
  seen.length = 0; t.reset('strawberry'); out.push(check('silent reset', seen.length === 0, String(seen.length)))
  got = run(sequence); out.push(check('after reset', got === want, got))
  t.reset('strawberry'); got = run([1, 0]); out.push(check('skipped thresholds', got === 'press,crack,break,release', got))
  t.reset('strawberry'); got = run([0.44, 0]); out.push(check('light press', got === 'press,release', got))
  let calls = 0
  const nested: Toy = mountToy(box, 'strawberry', e => { calls++; if (e === 'break') nested.reset('strawberry') })
  nested.squeeze(0.5, 0.5, 1); nested.squeeze(0.5, 0.5, 0); nested.dispose()
  out.push(check('reset inside callback', calls === 3, `${calls} events`))
  t.dispose(); t.dispose(); t.squeeze(0.5, 0.5, 1)
  out.push(check('dispose', box.childElementCount === 0, `${box.childElementCount} nodes left`))
  let failed = 0
  for (let i = 0; i < 20; i++) try { t = mountToy(box, (['strawberry', 'chocolate', 'ice'] as const)[i % 3], () => {}); t.squeeze(0.5, 0.5, 1); t.dispose() } catch { failed++ }
  out.push(check('20 mounts', failed === 0 && box.childElementCount === 0, `${failed} failed, ${box.childElementCount} canvases left`))
  box.remove()
  return out
}
$('test').onclick = selfTest

const engine = toy as Engine
if (!params.has('manual')) setInterval(() => {
  const s = engine.stats()
  meter.textContent = `${s.fps} fps · dpr ${s.ratio} · ${Math.round(s.triangles / 1000)}k tris · ${s.calls} calls · ${s.loose} loose`
}, 500)
Object.assign(window, { toy: engine, selfTest })
