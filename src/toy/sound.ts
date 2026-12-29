import type { Flavor, ToyEvent } from '../contract'

/**
 * Per-material sound effects, synthesised with Web Audio. No samples, no downloads.
 *   const sounds = createToySounds('strawberry')
 *   sounds.play(audioContext, event)   // pass undefined while muted, so the state still follows the toy
 *   sounds.reset(flavor)               // together with toy.reset(flavor)
 */
export interface ToySounds {
  play(ctx: BaseAudioContext | undefined, event: ToyEvent): void
  reset(flavor: Flavor): void
}

interface Bus { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer }
const buses = new WeakMap<BaseAudioContext, Bus>()

function bus(ctx: BaseAudioContext): Bus {
  let b = buses.get(ctx)
  if (!b) {
    const out = ctx.createDynamicsCompressor()
    out.threshold.value = -12; out.ratio.value = 6; out.attack.value = 0.002; out.release.value = 0.12
    out.connect(ctx.destination)
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    buses.set(ctx, (b = { ctx, out, noise }))
  }
  return b
}

const vary = (amount: number) => 1 + (Math.random() - 0.5) * 2 * amount

function envelope(b: Bus, at: number, attack: number, length: number, gain: number) {
  const g = b.ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + length)
  g.connect(b.out)
  return g
}

/** One dry fragment: a filtered burst of noise. */
function snap(b: Bus, at: number, freq: number, q: number, length: number, gain: number, type: BiquadFilterType = 'bandpass') {
  const src = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter()
  src.buffer = b.noise
  f.type = type; f.frequency.value = freq; f.Q.value = q
  src.connect(f).connect(envelope(b, at, 0.0008, length, gain))
  src.start(at, Math.random() * 0.6, length + 0.02)
}

/** One ringing or thumping body, optionally gliding in pitch. */
function tone(b: Bus, at: number, from: number, to: number, length: number, gain: number, attack = 0.001) {
  const o = b.ctx.createOscillator()
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + attack + length)
  o.connect(envelope(b, at, attack, length, gain))
  o.start(at); o.stop(at + attack + length + 0.02)
}

/** Wet, soft matter: noise through a gliding resonance that gurgles. */
function squelch(b: Bus, at: number, from: number, to: number, length: number, gain: number, bubble: number, q = 5) {
  const src = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter(), lfo = b.ctx.createOscillator(), depth = b.ctx.createGain()
  src.buffer = b.noise; src.loop = true
  f.type = 'lowpass'; f.Q.value = q
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + length)
  lfo.frequency.setValueAtTime(bubble * vary(0.15), at); lfo.frequency.linearRampToValueAtTime(bubble * 0.6, at + length)
  depth.gain.value = Math.min(from, to) * 0.6
  lfo.connect(depth).connect(f.frequency)
  src.connect(f).connect(envelope(b, at, length * 0.25, length * 0.75, gain))
  src.start(at, Math.random() * 0.8); lfo.start(at)
  src.stop(at + length + 0.02); lfo.stop(at + length + 0.02)
}

/** Glass-like partials. */
function chime(b: Bus, at: number, freq: number, length: number, gain: number) {
  const ratios = [1, 2.32, 3.87]
  for (let i = 0; i < 3; i++) if (freq * ratios[i] < 15000) tone(b, at, freq * ratios[i], freq * ratios[i] * 0.998, length / (1 + i * 0.7), gain / (1 + i * 1.3), 0.0006)
}

/** Balanced on what a phone speaker reproduces (above ~350 Hz). `press`/`release` differ before and after the break. */
const level: Record<Flavor, Record<ToyEvent | 'knead' | 'spring', number>> = {
  strawberry: { press: 5, crack: 2.1, break: 3, release: 5, knead: 2.4, spring: 3.4 },
  chocolate: { press: 4.5, crack: 1.8, break: 2.2, release: 4.5, knead: 0.8, spring: 1.8 },
  ice: { press: 4.2, crack: 2, break: 2.7, release: 6, knead: 3, spring: 2.4 },
}

type Voice = Record<ToyEvent, (b: Bus, t: number, open: boolean) => void>

const voices: Record<Flavor, Voice> = {
  // Thin sugar glaze over whipped cream: light, crisp, then airy and wet.
  strawberry: {
    press(b, t, open) {
      if (open) return squelch(b, t, 1500 * vary(0.15), 420, 0.24, 0.5, 19)
      snap(b, t, 2100 * vary(0.1), 1.2, 0.02, 0.24)
      tone(b, t, 640, 430, 0.05, 0.13)
    },
    crack(b, t) {
      for (let i = 0; i < 9; i++) snap(b, t + i * 0.021 * vary(0.5), 3000 + Math.random() * 3000, 2.2, 0.011 + Math.random() * 0.012, 0.5 * vary(0.4))
    },
    break(b, t) {
      snap(b, t, 2400, 0.7, 0.06, 0.65)
      for (let i = 0; i < 26; i++) { const k = i / 26; snap(b, t + 0.3 * k * k + Math.random() * 0.02, 2300 + Math.random() * 4200, 2, 0.01 + Math.random() * 0.018, 0.6 * (1 - k * 0.6)) }
      squelch(b, t + 0.05, 1900, 420, 0.34, 0.42, 16)
      for (let i = 0; i < 9; i++) snap(b, t + 0.45 + Math.random() * 0.45, 3500 + Math.random() * 2200, 4, 0.012, 0.13)
    },
    release(b, t, open) {
      if (open) { squelch(b, t, 420, 1350, 0.17, 0.36, 24); tone(b, t + 0.12, 380, 760, 0.045, 0.12) } else tone(b, t, 480, 720, 0.05, 0.1)
    },
  },
  // Thick couverture: a few deep, dry snaps with weight. The caramel is slow and sticky.
  chocolate: {
    press(b, t, open) {
      if (open) return squelch(b, t, 950 * vary(0.12), 330, 0.36, 0.85, 9, 8)
      snap(b, t, 620, 1, 0.03, 0.42)
      tone(b, t, 310, 170, 0.09, 0.32)
    },
    crack(b, t) {
      for (const [d, g] of [[0, 1], [0.055, 0.6], [0.13, 0.8]]) {
        const at = t + d * vary(0.2)
        snap(b, at, 1150 * vary(0.2), 1.3, 0.035, 0.85 * g)
        tone(b, at, 490 * vary(0.12), 220, 0.05, 0.36 * g)
      }
    },
    break(b, t) {
      tone(b, t, 330, 100, 0.17, 0.75)
      snap(b, t, 900, 0.6, 0.085, 1)
      for (let i = 0; i < 10; i++) { const at = t + 0.03 + i * 0.03 * vary(0.5); snap(b, at, 650 + Math.random() * 1100, 1.5, 0.03 + Math.random() * 0.025, 0.75 * (1 - i / 16)); if (i % 3 === 0) tone(b, at, 430 * vary(0.2), 220, 0.04, 0.22) }
      squelch(b, t + 0.08, 1000, 320, 0.5, 0.7, 8, 8)
      for (let i = 0; i < 6; i++) { const at = t + 0.45 + Math.random() * 0.4; snap(b, at, 750 + Math.random() * 500, 3, 0.03, 0.3); tone(b, at, 380 * vary(0.2), 250, 0.035, 0.09) }
    },
    release(b, t, open) {
      if (open) { squelch(b, t, 330, 950, 0.28, 0.7, 12, 9); tone(b, t + 0.23, 270, 590, 0.06, 0.3) } else tone(b, t, 220, 300, 0.07, 0.24)
    },
  },
  // Clear ice: bright, ringing, splintering. The jelly inside answers with a springy wobble.
  ice: {
    press(b, t, open) {
      if (open) { tone(b, t, 680 * vary(0.08), 380, 0.2, 0.34, 0.012); return squelch(b, t, 900, 350, 0.16, 0.2, 28, 9) }
      chime(b, t, 2350 * vary(0.05), 0.09, 0.13)
      snap(b, t, 6200, 2, 0.008, 0.25)
    },
    crack(b, t) {
      snap(b, t, 5200, 0.8, 0.03, 0.6, 'highpass')
      for (let i = 0; i < 5; i++) { const at = t + i * 0.036 * vary(0.5); chime(b, at, 2500 + Math.random() * 2300, 0.13, 0.12); snap(b, at, 7000 + Math.random() * 3000, 3, 0.008, 0.4) }
    },
    break(b, t) {
      snap(b, t, 4300, 0.7, 0.13, 0.65, 'highpass')
      tone(b, t, 720, 260, 0.06, 0.25)
      for (let i = 0; i < 15; i++) { const k = i / 15; chime(b, t + 0.42 * k * k + Math.random() * 0.02, 1900 + Math.random() * 3600, 0.12 + Math.random() * 0.22, 0.13 * (1 - k * 0.5)) }
      for (let i = 0; i < 8; i++) chime(b, t + 0.42 + Math.random() * 0.55, 3200 + Math.random() * 2600, 0.16, 0.045)
    },
    release(b, t, open) {
      if (open) for (let i = 0; i < 4; i++) tone(b, t + i * 0.075, 430 + i * 25, i % 2 ? 470 : 690, 0.075, 0.32 / (1 + i * 0.7), 0.012)
      else chime(b, t, 3100, 0.07, 0.06)
    },
  },
}

export function createToySounds(flavor: Flavor): ToySounds {
  let open = false
  return {
    play(ctx, event) {
      const wasOpen = open
      if (event === 'break') open = true
      if (ctx && ctx.state !== 'closed') {
        const main = bus(ctx), out = ctx.createGain()
        const kind = !wasOpen ? event : event === 'press' ? 'knead' : event === 'release' ? 'spring' : event
        out.gain.value = level[flavor][kind]
        out.connect(main.out)
        voices[flavor][event]({ ...main, out }, ctx.currentTime + 0.004, wasOpen)
        setTimeout(() => out.disconnect(), 2500)
      }
    },
    reset(next) { flavor = next; open = false },
  }
}
