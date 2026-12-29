import { Color, Vector3 } from 'three'
import type { Flavor } from '../contract'

/** Everything that differs between toys. Geometry, cracking and physics are shared. */
export interface Recipe {
  /** Maps a unit direction to a point on the toy. `detail` adds pores and ridges that only the shell has. */
  surface(d: Vector3, out: Vector3, detail: boolean): Vector3
  /** Outer shell colour at a direction. */
  paint(d: Vector3, p: Vector3, out: Color): Color
  /** Things glued on the shell (seeds, salt). They travel with the shard underneath. */
  studs: { dir: Vector3; size: Vector3; color: Color; round: boolean; sink: number }[]
  crown: boolean
  floor: number
  thickness: number
  /** Horizontal body radius used to keep loose shards outside the core. */
  bodyRadius(y: number): number
  wall: Color
  inner: Color
  shell: { roughness: number; clearcoat: number; clearcoatRoughness: number; rim: Color; crack: Color; glassy: boolean; env: number }
  core: { color: Color; deep: Color; rim: Color; roughness: number; clearcoat: number; env: number; lumps: number; glow: number; glitter?: number }
  crumb: Color
  shadow: Color
  bells?: boolean
  notice?: boolean
  yaw: number
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export { smooth }

export function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const fromPolar = (phi: number, az: number) =>
  new Vector3(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az))

function strawberry(): Recipe {
  const rnd = random(11)
  const studs: Recipe['studs'] = []
  const rows = 9
  for (let r = 0; r < rows; r++) {
    const phi = 0.74 + (r / (rows - 1)) * 1.98
    const n = Math.max(4, Math.round(Math.sin(phi) * 15.5))
    for (let i = 0; i < n; i++) {
      const az = ((i + (r % 2) * 0.5) / n) * Math.PI * 2 + (rnd() - 0.5) * 0.09 + r * 0.21
      const s = 0.88 + rnd() * 0.24
      studs.push({
        dir: fromPolar(phi + (rnd() - 0.5) * 0.06, az),
        size: new Vector3(0.032 * s, 0.052 * s, 0.02),
        color: new Color('#ffd46b').lerp(new Color('#f3a63c'), rnd() * 0.75),
        round: true, sink: 0.004,
      })
    }
  }
  const pale = new Color('#ffb9a8'), red = new Color('#f3243f'), deep = new Color('#cf0c32')
  return {
    studs, crown: true, floor: -1.03, thickness: 0.05, yaw: 0,
    surface(d, out, detail) {
      const c = Math.min(1, Math.max(-1, d.y)), s = Math.sqrt(1 - c * c)
      const phi = Math.acos(c), az = Math.atan2(d.z, d.x)
      let radius = 0.94 + 0.235 * c - 0.05 * c * c
      radius *= 1 + s * (0.02 * Math.cos(3 * az + 0.7) + 0.013 * Math.cos(2 * az - 1))
      let y = c * (0.98 - 0.11 * c) - 0.17 * Math.exp(-(phi * phi) / 0.13)
      // A soft flat foot so it sits on the table instead of balancing on a point.
      const foot = -0.98 - y
      if (foot > -0.12) y = -0.98 - (foot > 0.12 ? 0 : -((0.12 - foot) ** 2) / 0.48)
      out.set(d.x * radius, y, d.z * radius)
      if (detail) {
        let pore = 0
        for (const stud of studs) {
          const k = 1 - d.dot(stud.dir)
          if (k < 0.012) pore = Math.max(pore, Math.exp(-k / 0.0017))
        }
        out.multiplyScalar(1 - 0.036 * pore)
      }
      return out
    },
    paint(d, _p, out) {
      const phi = Math.acos(Math.min(1, Math.max(-1, d.y)))
      out.copy(pale).lerp(red, smooth(0.3, 1.05, phi + 0.06 * Math.sin(d.x * 9 + d.z * 7)))
      out.lerp(deep, smooth(1.5, 2.9, phi) * 0.75)
      let pore = 0
      for (const stud of studs) {
        const k = 1 - d.dot(stud.dir)
        if (k < 0.012) pore = Math.max(pore, Math.exp(-k / 0.0026))
      }
      return out.lerp(deep, pore * 0.55)
    },
    bodyRadius: y => 1.0 * Math.sqrt(Math.max(0, 1 - (y / 1.12) ** 2)) * (1 + 0.14 * y),
    wall: new Color('#ff9fae'), inner: new Color('#ffe3dc'),
    shell: { roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.13, rim: new Color('#ff6f86').multiplyScalar(0.4), crack: new Color('#ffd9d9'), glassy: false, env: 0.95 },
    core: { color: new Color('#fffaf2'), deep: new Color('#ffb4bc'), rim: new Color('#ffe3da').multiplyScalar(0.3), roughness: 0.38, clearcoat: 0.8, env: 1.0, lumps: 1, glow: 0.17 },
    crumb: new Color('#ff5a72'), shadow: new Color('#8c1c3e'),
  }
}

function block(half: Vector3, power: number, d: Vector3, out: Vector3) {
  const r = Math.pow(Math.abs(d.x) ** power + Math.abs(d.y) ** power + Math.abs(d.z) ** power, -1 / power)
  return out.set(d.x * r * half.x, d.y * r * half.y, d.z * r * half.z)
}

function chocolate(): Recipe {
  const rnd = random(23)
  const half = new Vector3(0.83, 0.74, 0.83)
  const studs: Recipe['studs'] = []
  for (let i = 0; i < 26; i++) {
    const s = 0.018 + rnd() * 0.022
    studs.push({
      dir: new Vector3((rnd() - 0.5) * 1.35, 1, (rnd() - 0.5) * 1.35).normalize(),
      size: new Vector3(s, s, s * 0.7), color: new Color('#fffaf0'), round: false, sink: -0.006,
    })
  }
  const milk = new Color('#6b3520'), dark = new Color('#42200f'), glaze = new Color('#96522f')
  // Piped zigzag running over the top and down the sides.
  const ribbon = (p: Vector3) => {
    const wave = p.x + 0.13 * Math.sin(p.z * 5.2 + p.y * 1.4)
    const k = Math.abs(((((wave * 2.3) % 1) + 1.5) % 1) - 0.5)
    return smooth(0.23, 0.02, k) * smooth(-0.15, 0.3, p.y + 0.16 * Math.sin(p.x * 11 + p.z * 4))
  }
  return {
    studs, crown: false, floor: -0.79, thickness: 0.062, yaw: 0.62,
    surface(d, out, detail) {
      block(half, 5.5, d, out)
      if (detail) out.multiplyScalar(1 + 0.05 * ribbon(out))
      return out
    },
    paint(d, p, out) {
      return out.copy(dark).lerp(milk, smooth(-0.8, 0.7, d.y)).lerp(glaze, ribbon(p) * 0.75)
    },
    bodyRadius: y => (Math.abs(y) < 0.78 ? 0.98 : 0.5),
    wall: new Color('#8a4c2b'), inner: new Color('#b0692f'),
    shell: { roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.24, rim: new Color('#c98757').multiplyScalar(0.2), crack: new Color('#d99a66'), glassy: false, env: 1.05 },
    core: { color: new Color('#f39a1f'), deep: new Color('#b4490a'), rim: new Color('#ffc65c').multiplyScalar(0.55), roughness: 0.2, clearcoat: 1, env: 1.0, lumps: 0.55, glow: 0.16 },
    crumb: new Color('#5a2a15'), shadow: new Color('#5a2a22'),
  }
}

function ice(): Recipe {
  const half = new Vector3(0.82, 0.8, 0.82)
  const clear = new Color('#bfeaff'), blue = new Color('#6cc7f5')
  return {
    studs: [], crown: false, floor: -0.85, thickness: 0.07, yaw: 0.58,
    surface(d, out, detail) {
      block(half, 7, d, out)
      // Slightly melted, uneven faces.
      if (detail) out.multiplyScalar(1 + 0.011 * Math.sin(out.x * 7.1 + out.y * 3.3) * Math.sin(out.y * 6.3 - out.z * 5.7))
      return out
    },
    paint: (d, _p, out) => out.copy(clear).lerp(blue, smooth(0.6, -0.9, d.y) * 0.7),
    bodyRadius: y => (Math.abs(y) < 0.84 ? 0.98 : 0.5),
    wall: new Color('#e6f8ff'), inner: new Color('#d3f1ff'),
    shell: { roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, rim: new Color('#d9f5ff').multiplyScalar(0.5), crack: new Color('#ffffff'), glassy: true, env: 1.35 },
    core: { color: new Color('#3fb6f2'), deep: new Color('#1668c9'), rim: new Color('#a8ecff').multiplyScalar(0.75), roughness: 0.1, clearcoat: 1, env: 1.1, lumps: 0.35, glow: 0.2 },
    crumb: new Color('#dff6ff'), shadow: new Color('#23618f'),
  }
}

export const recipes: Record<Flavor, () => Recipe> = { strawberry, chocolate, ice }
