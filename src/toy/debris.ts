import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, SphereGeometry, Vector3 } from 'three'
import { random } from './shapes'

/** Fixed pool of small falling bits. No allocation after construction. */
export class Debris {
  readonly mesh: InstancedMesh
  private readonly data: Float32Array // x y z vx vy vz size age spin splat
  private cursor = 0
  private live = false
  private readonly rnd = random(77)
  private readonly m = new Matrix4()
  private readonly q = new Quaternion()
  private readonly axis = new Vector3()
  private readonly s = new Vector3()
  private readonly p = new Vector3()

  constructor(private readonly count: number, private readonly wet: boolean) {
    const material = new MeshPhysicalMaterial({ roughness: wet ? 0.35 : 0.45, clearcoat: wet ? 0.6 : 0.5, flatShading: !wet })
    this.mesh = new InstancedMesh(wet ? new SphereGeometry(1, 12, 9) : new IcosahedronGeometry(1, 0), material, count)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.data = new Float32Array(count * 10)
    this.clear()
  }

  look(color: Color, glassy: boolean) {
    const m = this.mesh.material as MeshPhysicalMaterial
    m.color.copy(color)
    m.transparent = glassy && !this.wet
    m.opacity = m.transparent ? 0.7 : 1
    m.needsUpdate = true
  }

  spawn(at: Vector3, out: Vector3, speed: number, size: number) {
    const d = this.data, o = this.cursor * 10, r = this.rnd
    this.cursor = (this.cursor + 1) % this.count
    d[o] = at.x; d[o + 1] = at.y; d[o + 2] = at.z
    d[o + 3] = (out.x + (r() - 0.5) * 1.3) * speed
    d[o + 4] = (out.y + (r() - 0.2) * 1.2) * speed
    d[o + 5] = (out.z + (r() - 0.5) * 1.1) * speed
    d[o + 6] = size * (0.5 + r() * 0.9); d[o + 7] = 0; d[o + 8] = (r() - 0.5) * 24; d[o + 9] = 0
    this.live = true
  }

  clear() {
    this.data.fill(0)
    this.live = true
    this.step(0, -1, () => 0)
    this.live = false
    this.mesh.visible = false
  }

  step(dt: number, floor: number, bodyRadius: (y: number) => number) {
    if (!this.live) return false
    const d = this.data
    let moving = false
    for (let i = 0; i < this.count; i++) {
      const o = i * 10
      let size = d[o + 6]
      if (size > 0) {
        d[o + 7] += dt
        const rest = floor + size * (this.wet ? 0.35 : 0.6)
        d[o + 4] -= 9.5 * dt
        d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt
        const flat = Math.hypot(d[o], d[o + 2]) || 1e-4, wall = bodyRadius(d[o + 1]) + size
        if (flat < wall && d[o + 7] > 0.12) { const k = 1 + (wall / flat - 1) * Math.min(1, dt * 14); d[o] *= k; d[o + 2] *= k }
        if (d[o + 1] < rest) {
          d[o + 1] = rest
          const hit = -d[o + 4]
          d[o + 4] = !this.wet && hit > 0.7 ? hit * 0.32 : 0
          const drag = Math.exp(-dt * (this.wet ? 16 : 7))
          d[o + 3] *= drag; d[o + 5] *= drag; d[o + 8] *= drag
          if (this.wet) d[o + 9] += (1 - d[o + 9]) * Math.min(1, dt * 16)
        }
        if (Math.abs(d[o + 3]) + Math.abs(d[o + 5]) + Math.abs(d[o + 4]) > 0.03) moving = true
        // Tidy up so repeated play never litters the table.
        const fade = Math.min(1, Math.max(0, (this.wet ? 7 : 5) - d[o + 7]))
        if (fade <= 0) d[o + 6] = 0
        else moving = true
        size *= fade
      }
      this.axis.set(Math.sin(i * 3.1), Math.cos(i * 1.7), Math.sin(i * 5.3)).normalize()
      if (this.wet) this.q.identity(); else this.q.setFromAxisAngle(this.axis, i + d[o + 8] * Math.min(d[o + 7], 1.4))
      const w = d[o + 9]
      if (this.wet) this.s.set(size * (1 + w * 0.7), size * (1 - w * 0.55), size * (1 + w * 0.7)); else this.s.set(size, size * 0.55, size * 0.8)
      this.mesh.setMatrixAt(i, this.m.compose(this.p.set(d[o], d[o + 1], d[o + 2]), this.q, this.s))
    }
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.visible = this.live = moving
    return moving
  }

  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as MeshPhysicalMaterial).dispose(); this.mesh.dispose() }
}
