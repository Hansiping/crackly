import cues from './cues.json'
export { cues }
export type Key = number[]
export const W = cues.width, H = cues.height, FPS = cues.fps
/** The simulation always advances in these fixed ticks, whatever the render quality. */
export const TICKS = 8

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
export const outExpo = (x: number) => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)
export const outCubic = (x: number) => 1 - (1 - x) ** 3
export const inCubic = (x: number) => x ** 3
export const inOut = (x: number) => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2
/** Unit step response of an underdamped spring: closed form, so any frame can be drawn on its own. */
export function spring(t: number, freq = 3.2, damp = .42) {
  if (t <= 0) return 0
  const w = freq * 2 * Math.PI, d = w * Math.sqrt(1 - damp * damp)
  return 1 - Math.exp(-damp * w * t) * (Math.cos(d * t) + damp * w / d * Math.sin(d * t))
}
export function linear(keys: Key[], t: number, k = 1) {
  if (t <= keys[0][0]) return keys[0][k]
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return mix(keys[i - 1][k], keys[i][k], prog(t, keys[i - 1][0], keys[i][0]))
  return keys[keys.length - 1][k]
}
/** Monotone cubic (Fritsch–Carlson): camera moves glide through their keys and never overshoot. */
export function glide(keys: Key[], t: number, k = 1) {
  const n = keys.length
  if (n < 2 || t <= keys[0][0]) return keys[0][k]
  if (t >= keys[n - 1][0]) return keys[n - 1][k]
  const slope = (i: number) => (keys[i + 1][k] - keys[i][k]) / (keys[i + 1][0] - keys[i][0])
  const tangent = (i: number) => {
    if (i === 0 || i === n - 1) return 0
    const a = slope(i - 1), b = slope(i)
    return a * b <= 0 ? 0 : 3 * a * b / (a + b + Math.max(Math.abs(a), Math.abs(b)) * Math.sign(a))
  }
  let i = 0
  while (t >= keys[i + 1][0]) i++
  const h = keys[i + 1][0] - keys[i][0], s = (t - keys[i][0]) / h, s2 = s * s, s3 = s2 * s
  return (2 * s3 - 3 * s2 + 1) * keys[i][k] + (s3 - 2 * s2 + s) * h * tangent(i) + (3 * s2 - 2 * s3) * keys[i + 1][k] + (s3 - s2) * h * tangent(i + 1)
}
export interface Pose { az: number; el: number; dist: number; look: [number, number, number] }
export const pose = (keys: Key[], t: number): Pose => ({
  az: glide(keys, t, 1), el: glide(keys, t, 2), dist: glide(keys, t, 3), look: [glide(keys, t, 4), glide(keys, t, 5), glide(keys, t, 6)],
})
/** Lens and shutter samples of one frame: tick inside the frame, position on the lens, pixel jitter. */
export interface Sample { tick: number; /** Exact shutter time in ticks, for everything that is a closed formula. */ exact: number; lens: [number, number]; jitter: [number, number] }
export function samples(count: number): Sample[] {
  return Array.from({ length: count }, (_, i) => {
    const a = i * 2.399963, r = Math.sqrt((i + .5) / count)
    return { tick: count === 1 ? 0 : Math.floor(i * (TICKS / 2) / count), exact: i * (TICKS / 2) / count, lens: count === 1 ? [0, 0] : [Math.cos(a) * r, Math.sin(a) * r], jitter: count === 1 ? [0, 0] : [((i * .7549) % 1) - .5, ((i * .5698) % 1) - .5] }
  })
}
