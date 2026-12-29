import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshPhysicalMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { bakeStudio, lightRig, table } from '../../src/toy/studio'
import { cues, H, W, type Pose, type Sample } from '../timeline'
import { aimCamera } from './toy'

/** Inflates a glyph like a balloon: solve ∇²u = -1 inside the outline, height = √u. Normals come from the field itself. */
function inflate(ch: string, res: number) {
  const over = 4, pad = 6, probe = document.createElement('canvas').getContext('2d')!
  probe.font = `700 ${res * over}px Fredoka`
  const width = probe.measureText(ch).width / over
  const w = Math.ceil(width) + pad * 2, h = Math.ceil(res * 1.25) + pad * 2, base = pad + Math.round(res * .92)
  const big = document.createElement('canvas'); big.width = w * over; big.height = h * over
  const b = big.getContext('2d')!; b.font = probe.font; b.fillText(ch, pad * over, base * over)
  const src = b.getImageData(0, 0, big.width, big.height).data
  let m = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0
    for (let j = 0; j < over; j++) for (let i = 0; i < over; i++) a += src[((y * over + j) * big.width + x * over + i) * 4 + 3]
    m[y * w + x] = a / 255 / over / over
  }
  const blur = (f: Float32Array) => { const o = f.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; o[i] = (f[i] * 4 + (f[i - 1] + f[i + 1] + f[i - w] + f[i + w]) * 2 + f[i - w - 1] + f[i - w + 1] + f[i + w - 1] + f[i + w + 1]) / 16 } return o }
  m = blur(blur(m))
  let u = new Float32Array(w * h)
  for (let k = 0; k < 900; k++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x
    if (m[i] < .5) continue
    u[i] += 1.85 * ((u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + 1) / 4 - u[i])
    if (u[i] < 0) u[i] = 0
  }
  // Extend smoothly past the outline so the field crosses zero there instead of stepping.
  for (let i = 0; i < u.length; i++) if (m[i] < .5) u[i] = (m[i] - .5) * 8
  u = blur(u)
  const gx = (i: number) => (u[i + 1] - u[i - 1]) / 2, gy = (i: number) => (u[i + w] - u[i - w]) / 2
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], K = .92 / res * 1.55
  type V = [number, number, number, number, number]
  const at = (x: number, y: number): V => { const i = y * w + x, e = x > 0 && y > 0 && x < w - 1 && y < h - 1; return [x, y, u[i], e ? gx(i) : 0, e ? gy(i) : 0] }
  const cut = (a: V, c: V): V => { const f = a[2] / (a[2] - c[2]); return a.map((v, k) => k === 2 ? 0 : v + (c[k] - v) * f) as V }
  const seen = new Map<string, number>()
  const put = (v: V, side: number) => {
    const key = `${v[0].toFixed(3)},${v[1].toFixed(3)},${side}`
    let id = seen.get(key)
    if (id !== undefined) return id
    const z = Math.sqrt(Math.max(0, v[2])), s = 1.55
    // implicit surface z² = s²u
    const nx = -v[3] * s * s, ny = v[4] * s * s, nz = 2 * z * s, l = Math.hypot(nx, ny, nz) || 1
    pos.push((v[0] - w / 2) / res, (base - v[1]) / res, side * z * K); nor.push(nx / l, ny / l, side * nz / l)
    seen.set(key, id = pos.length / 3 - 1); return id
  }
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const q = [at(x, y), at(x, y + 1), at(x + 1, y + 1), at(x + 1, y)]
    if (q.every(v => v[2] <= 0)) continue
    for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      const poly: V[] = []
      tri.forEach((a, k) => { const c = tri[(k + 1) % 3]; if (a[2] > 0) poly.push(a); if (a[2] > 0 !== c[2] > 0) poly.push(cut(a, c)) })
      for (let k = 1; k < poly.length - 1; k++) for (const side of [1, -1]) {
        const ids = [poly[0], poly[k], poly[k + 1]].map(v => put(v, side))
        idx.push(ids[0], ids[side > 0 ? 1 : 2], ids[side > 0 ? 2 : 1])
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx)
  return { geometry: g, advance: width / res }
}

const WORD = 'Crackly'
export class Letters {
  private pools: { visible: boolean; scale: any }[] = []
  renderer = new WebGLRenderer({ antialias: true, alpha: true })
  scene = new Scene(); camera = new PerspectiveCamera(); group = new Group()
  letters: { mesh: Group; x: number }[] = []
  private origin = new Vector3(0, 0, cues.finale.letters.z)
  constructor() {
    const r = this.renderer
    r.setPixelRatio(1); r.setSize(W, H, false); r.toneMapping = NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.setClearAlpha(0)
    this.scene.environment = bakeStudio(r).texture; this.scene.environmentIntensity = .62
    const { key } = lightRig(this.scene, 2048), c = key.shadow.camera
    c.left = -3.4; c.right = 3.4; c.top = 2.4; c.bottom = -2.4; key.shadow.radius = 7
    const ground = table(); ground.tint(new Color('#a8485c'), 0); this.scene.add(ground.cast)
    const skin = new MeshPhysicalMaterial({ color: '#f4476f', roughness: .3, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1, transparent: true })
    skin.onBeforeCompile = s => {
      // The same cheap translucency and rim as the toys' filling.
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float facing = saturate(dot(normal, normalize(vViewPosition))); outgoingLight += vec3(1.,.55,.6)*.3*pow(1.-facing,2.4) + diffuseColor.rgb*.1;\n#include <opaque_fragment>')
    }
    const made = [...WORD].map(ch => inflate(ch, 96)), track = .012, total = made.reduce((s, g) => s + g.advance + track, -track)
    // Round letters rest on the table; the y keeps its baseline and lets its tail hang over it.
    const SIZE = cues.finale.letters.width / total, BASE = .02
    let x = -total / 2
    for (const [n, g] of made.entries()) {
      const ch = WORD[n]
      g.geometry.computeBoundingBox()
      const mesh = new Mesh(g.geometry, skin), holder = new Group()
      mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 2; mesh.scale.setScalar(SIZE); mesh.position.y = BASE + (/[y]/.test(ch) ? 0 : -g.geometry.boundingBox!.min.y * SIZE)
      holder.add(mesh); holder.position.x = (x + g.advance / 2) * SIZE; x += g.advance + track
      this.letters.push({ mesh: holder, x: holder.position.x }); this.group.add(holder)
    }
    // One contact shadow per letter, so none shows before its letter has landed.
    this.letters.forEach(l => { const p = ground.pool.clone(); p.position.x = l.x; this.scene.add(p); this.pools.push(p) })
    this.scene.add(this.group)
  }
  render(t: number, pose: Pose, s: Sample, aperture: number) {
    const { start, stagger, fall } = cues.finale.letters
    this.letters.forEach(({ mesh }, i) => {
      const t0 = start + i * stagger, hit = t0 + fall, u = t - hit
      mesh.visible = t >= t0
      const near = Math.min(1, Math.max(0, (t - t0) / fall)) ** 3
      this.pools[i].visible = near > 0; this.pools[i].scale.set(1.15 * near + .001, .8 * near + .001, 1)
      if (t < hit) {
        const k = (t - t0) / fall
        mesh.position.y = 3.4 * (1 - k * k); mesh.scale.set(.93, 1.1, .93); mesh.rotation.z = (i % 2 ? -1 : 1) * .1 * (1 - k)
      } else {
        // Volume-preserving squash that rings out.
        const wob = Math.exp(-u * 4.6) * Math.cos(u * 21), sy = 1 - .34 * wob * Math.min(1, u * 30 + .35), breathe = .006 * Math.sin(u * 2.4 + i * .7)
        mesh.position.y = 0; mesh.scale.set(1 / Math.sqrt(sy), sy + breathe, 1 / Math.sqrt(sy))
        mesh.rotation.z = (i % 2 ? 1 : -1) * .05 * Math.exp(-u * 4) * Math.sin(u * 17)
      }
    })
    aimCamera(this.camera, pose, s, aperture, [0, 0, W, H], this.origin)
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement
  }
}
