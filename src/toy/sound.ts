import type { Flavor, ToyEvent, Worry } from '../contract'

/**
 * Per-material sound effects, synthesised with Web Audio. No samples, no downloads.
 *   const sounds = createToySounds('strawberry')
 *   sounds.play(audioContext, event)   // pass undefined while muted, so the state still follows the toy
 *   sounds.reset(flavor)               // together with toy.reset(flavor)
 */
export interface ToySounds {
  play(ctx: BaseAudioContext | undefined, event: ToyEvent): void
  reset(flavor: Flavor, worry?:Worry): void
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
      // Finger on a brittle bar. Keep pitched sweeps out of the shell attack.
      snap(b, t, 680, 0.75, 0.027, 0.25)
      snap(b, t + 0.007, 2200, 0.8, 0.014, 0.09)
    },
    crack(b, t) {
      snap(b, t, 1650 * vary(0.12), 0.85, 0.029, 0.84)
      snap(b, t + 0.004, 3400, 1, 0.018, 0.35)
      snap(b, t + 0.038 * vary(0.3), 970, 1, 0.021, 0.42)
    },
    break(b, t) {
      snap(b, t, 760, 0.7, 0.066, 1.1)
      snap(b, t + 0.002, 2400, 0.8, 0.034, 0.9)
      for (let i = 0; i < 9; i++) {
        const at = t + 0.014 + i * i * 0.003 * vary(0.2)
        snap(b, at, 1100 + Math.random() * 2400, 1.1, 0.025, 0.54 * (1 - i / 10))
      }
    },
    release(b, t, open) {
      if (open) squelch(b, t, 370, 640, 0.16, 0.29, 6, 5)
      else snap(b, t, 820, 0.8, 0.022, 0.16)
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
  let open = false, worry:Worry|undefined, ring:GainNode|undefined
  function stopRing(){
    ring?.disconnect()
    ring=undefined
  }
  return {
    play(ctx, event) {
      if(event!=='press')stopRing()
      // A deferred break still belongs to the shell, even after the visual break.
      const wasOpen = open && event !== 'break'
      if (event === 'break') open = true
      if (ctx && ctx.state !== 'closed') {
        const main = bus(ctx), out = ctx.createGain()
        const kind = !wasOpen ? event : event === 'press' ? 'knead' : event === 'release' ? 'spring' : event
        out.gain.value = level[flavor][kind]
        out.connect(main.out)
        const b={ ...main, out }, t=ctx.currentTime+.004
        if(worry==='alarm'&&!wasOpen&&event==='press'){
          ring=out
          for(let i=0;i<8;i++)chime(b,t+i*.082,1050+i%2*260,.107,.078/(1+i*.43))
        }else if(worry==='limit'&&!wasOpen){
          if(event==='press')snap(b,t,840,.9,.042,.29)
          if(event==='crack')for(let i=0;i<6;i++)snap(b,t+.022*i,2800+Math.random()*2200,1.2,.035,.52/(1+i*.24))
          if(event==='break'){
            snap(b,t,1300,.6,.096,.94)
            for(let i=0;i<11;i++)chime(b,t+i*i*.003,1600+Math.random()*2300,.19,.12/(1+i*.2))
          }
          if(event==='release')snap(b,t,1100,.9,.024,.13)
        }else if(worry==='heart'&&!wasOpen&&event==='break'){
          snap(b,t,3400,.8,.084,.62)
          for(let i=0;i<14;i++)chime(b,t+i*.033,1200+Math.random()*2000,.36,.135/(1+i*.24))
        }else voices[flavor][event](b,t,wasOpen)
        setTimeout(() => out.disconnect(), 2500)
      }
    },
    reset(next,key) { stopRing(); worry=key; flavor = next; open = false },
  }
}

// A short, independent sound check. Never changes the toy's shell or ring state.
export function confirmSound(ctx:AudioContext){
  const main=bus(ctx), at=ctx.currentTime+.01
  snap(main,at,1550,1,.07,.65)
  snap(main,at+.07,2300,1,.09,.52)
}
