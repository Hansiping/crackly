import { createToySounds } from '../../src/toy/sound'
import { random } from '../../src/toy/shapes'
import type { Flavor, Worry } from '../../src/contract'
import { cues } from '../timeline'
import type { Hit } from '../scenes/toy'

/*
 * The soundtrack. Every crack, break and squish is the product's own synthesiser (src/toy/sound.ts), triggered at the
 * instants the physics engine reported while the picture was rendered. Foley around it (creaks, liquid, keys, letters)
 * is synthesised below. No samples, no music, no downloads.
 */
const RATE = 48000, LENGTH = cues.duration
const seeded = (seed: number) => { Math.random = random(seed) }

async function toy(name: string, hits: Hit[]) {
  const spec = cues.takes[name as 'limit'], worry = ['limit', 'alarm', 'heart'].includes(name) ? name as Worry : undefined
  seeded(100 + spec.seed)
  const ctx = new OfflineAudioContext(2, RATE * LENGTH, RATE), sounds = createToySounds('strawberry')
  // As in src/main.tsx: the heart borrows the ice voice, the other objects the strawberry voice.
  sounds.reset(name === 'heart' ? 'ice' : 'strawberry', worry)
  const events = hits.filter(h => h.take === name).map(h => ({ t: h.t, event: h.event }))
  if (name === 'alarm') {
    // One press rings the bells for 0.66 s. Ring again until the shell cracks: play() then cuts the bells itself.
    const press = events.find(e => e.event === 'press')!.t, crack = events.find(e => e.event === 'crack')!.t
    for (let t = press + cues.sound.ring; t < crack - .05; t += cues.sound.ring) events.push({ t, event: 'press' })
  }
  events.sort((a, b) => a.t - b.t)
  for (const e of events) void ctx.suspend(Math.max(0, e.t - .004)).then(() => { sounds.play(ctx, e.event); void ctx.resume() })
  return ctx.startRendering()
}

async function foley(hits: Hit[]) {
  seeded(4242)
  const ctx = new OfflineAudioContext(2, RATE * LENGTH, RATE), noise = ctx.createBuffer(1, RATE * 2, RATE), nd = noise.getChannelData(0)
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
  const env = (t: number, a: number, d: number, g: number, pan = 0) => {
    const n = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = pan
    n.gain.setValueAtTime(1e-4, t); n.gain.exponentialRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(1e-4, t + a + d)
    n.connect(p).connect(ctx.destination); return n
  }
  const tone = (t: number, f0: number, f1: number, a: number, d: number, g: number, pan = 0, type: OscillatorType = 'sine') => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d)
    o.connect(env(t, a, d, g, pan)); o.start(t); o.stop(t + a + d + .02)
  }
  const hiss = (t: number, type: BiquadFilterType, f0: number, f1: number, q: number, a: number, d: number, g: number, pan = 0) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d)
    s.connect(f).connect(env(t, a, d, g, pan)); s.start(t, Math.random()); s.stop(t + a + d + .02)
  }
  // Shell under load: sparse micro-crackles that crowd together as the pressure climbs.
  for (const [a, b] of cues.sound.creak) for (let t = a; t < b;) {
    const k = (t - a) / (b - a)
    hiss(t, 'bandpass', 2600 + Math.random() * 3600, 2400, 3, .0006, .008 + Math.random() * .012, .05 + .13 * k * Math.random(), Math.random() * 1.2 - .6)
    t += (.075 - .05 * k) * (.4 + Math.random() * 1.2)
  }
  // Liquid: a soft gulp while it floods, bubbles as it opens.
  for (const l of cues.liquid) {
    hiss(l.cover, 'lowpass', 260, 1500, 3, .2, .16, .34); tone(l.cover + .02, 120, 330, .12, .2, .2)
    hiss(l.cut - .02, 'lowpass', 1400, 300, 4, .05, l.clear - l.cut + .06, .2)
    for (let i = 0; i < 5; i++) { const f = 260 + Math.random() * 260; tone(l.cut + .03 + i * .05 + Math.random() * .02, f, f * 2.1, .012, .05, .08, Math.random() * 1.4 - .7) }
  }
  // Real taps and keystrokes of the app shot.
  const A = cues.app
  for (const t of [A.tapBerry, A.focus, A.tapPrint]) { tone(t, 520, 300, .002, .05, .2); hiss(t, 'bandpass', 2400, 1800, 1, .001, .018, .22) }
  for (let i = 0; i < A.text.length; i++) { const t = A.type[0] + (i + .5) / A.text.length * (A.type[1] - A.type[0]); hiss(t, 'bandpass', 2100 + Math.random() * 900, 1700, 1.6, .001, .02, .17, i / 16 * .5 - .25); tone(t, 330 + Math.random() * 60, 240, .001, .025, .06) }
  tone(A.tapPrint + .03, 330, 700, .01, .09, .16)
  tone(A.dive[0], 180, 420, .16, .2, .1); hiss(A.dive[0], 'bandpass', 500, 1500, .8, .16, .2, .06)
  // ∞ pops in.
  tone(cues.infinity.in, 420, 880, .008, .1, .16); tone(cues.infinity.in + .07, 1318, 1310, .004, .4, .05)
  // Finale: drops pop into toys, balloon letters land on a rising scale, every toy gets one soft squeeze.
  cues.finale.toys.forEach((m, i) => {
    const pan = m.at[0] / 3
    tone(m.pop, 260 + i * 30, 640 + i * 50, .006, .07, .17, pan); hiss(m.pop, 'bandpass', 1500, 2600, 1.5, .002, .025, .08, pan)
    hiss(m.tap - .1, 'lowpass', 420, 900, 5, .05, .1, .07, pan); tone(m.tap + .11, 210 + i * 18, 330 + i * 24, .01, .14, .09, pan)
    tone(m.again + .01, 220 + i * 18, 350 + i * 24, .012, .2, .06, pan)
  })
  const L = cues.finale.letters
  ;[0, 2, 4, 7, 9, 12, 16].forEach((n, i) => {
    const t = L.start + i * L.stagger + L.fall, f = 261.6 * 2 ** (n / 12), pan = i / 6 * .9 - .45
    tone(t, 150, 72, .003, .1, .13, pan) // soft thump
    tone(t, f * .84, f, .012, .42, .075, pan); tone(t, f * 2, f * 2.005, .006, .22, .022, pan)
    // Rubbery ring-out, following the letters' own 21 rad/s wobble.
    const o = ctx.createOscillator(), v = ctx.createOscillator(), depth = ctx.createGain(); o.frequency.value = f; v.frequency.value = 21 / Math.PI; depth.gain.setValueAtTime(f * .07, t); depth.gain.exponentialRampToValueAtTime(.5, t + .7)
    v.connect(depth).connect(o.frequency); o.connect(env(t + .03, .03, .62, .034, pan)); o.start(t); v.start(t); o.stop(t + .75); v.stop(t + .75)
  })
  void hits
  return ctx.startRendering()
}

async function mix(hits: Hit[]) {
  const native = window.setTimeout, rnd = Math.random
  // sound.ts tidies its nodes on a wall clock; offline rendering outruns it.
  ;(window as any).setTimeout = () => 0
  const names = Object.keys(cues.takes), stems = [...await Promise.all(names.map(n => toy(n, hits))).catch(e => { throw e }), await foley(hits)]
  const ctx = new OfflineAudioContext(2, RATE * LENGTH, RATE), dry = ctx.createGain(), room = ctx.createConvolver(), wet = ctx.createGain()
  seeded(77)
  const ir = ctx.createBuffer(2, RATE * .55, RATE)
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE; low += ((Math.random() * 2 - 1) - low) * .35; d[i] = low * Math.exp(-t * 11) * (t < .006 ? 0 : 1) } }
  room.buffer = ir; wet.gain.value = .16
  dry.connect(ctx.destination); dry.connect(room).connect(wet).connect(ctx.destination)
  stems.forEach((b, i) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = i < names.length ? cues.sound.gain[names[i] as 'limit'] : .9
    s.connect(g).connect(dry); s.start()
  })
  const out = await ctx.startRendering()
  window.setTimeout = native; Math.random = rnd
  const inter = new Float32Array(out.length * 2), l = out.getChannelData(0), r = out.getChannelData(1)
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, fade = Math.min(1, t / .005, Math.max(0, (LENGTH - t) / .12))
    inter[i * 2] = l[i] * fade; inter[i * 2 + 1] = r[i] * fade
  }
  return inter
}
;(window as any).__mix = async (hits: Hit[], url: string) => { await fetch(url, { method: 'POST', body: (await mix(hits)).buffer }) }
;(window as any).__ready = true
