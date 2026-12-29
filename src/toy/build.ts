import {
  BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, SphereGeometry, OctahedronGeometry, Quaternion, Matrix4, Vector3,
} from 'three'
import { random, smooth, type Recipe } from './shapes'

export interface Shard { center: Vector3; normal: Vector3; radius: number }
export interface Body {
  shell: BufferGeometry
  core: BufferGeometry
  crown: BufferGeometry | null
  /** Coarse closed surface for ray picking. */
  pick: BufferGeometry
  shards: Shard[]
  dispose(): void
}

type P3 = [number, number, number]

/** Bends straight Voronoi borders into irregular, brittle looking fracture lines. */
function bend(x: number, y: number, z: number, out: Vector3) {
  return out.set(
    x + 0.03 * Math.sin(8.3 * y + 1.7) + 0.011 * Math.sin(21 * z + 4) + 0.0045 * Math.sin(53 * y + 31 * z),
    y + 0.03 * Math.sin(7.7 * z + 0.4) + 0.011 * Math.sin(23 * x + 1) + 0.0045 * Math.sin(49 * z + 37 * x),
    z + 0.03 * Math.sin(8.9 * x + 2.9) + 0.011 * Math.sin(20 * y + 2) + 0.0045 * Math.sin(57 * x + 29 * y),
  ).normalize()
}

function sites(count: number, seed: number, jitter: number) {
  const rnd = random(seed), list: Vector3[] = []
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963
    list.push(new Vector3(r * Math.cos(a) + (rnd() - 0.5) * jitter, y + (rnd() - 0.5) * jitter, r * Math.sin(a) + (rnd() - 0.5) * jitter).normalize())
  }
  return list
}

/** Distance from q to the closest border of the cell it is in (or of `cell`). */
function border(q: Vector3, list: Vector3[], cell = -1) {
  if (cell < 0) {
    let best = -2
    for (let i = 0; i < list.length; i++) { const s = q.dot(list[i]); if (s > best) { best = s; cell = i } }
  }
  const own = list[cell], base = q.dot(own)
  let min = 1
  for (let j = 0; j < list.length; j++) {
    if (j === cell) continue
    const o = list[j], gap = base - q.dot(o)
    if (gap > min * 2) continue
    const d = gap / Math.hypot(own.x - o.x, own.y - o.y, own.z - o.z)
    if (d < min) min = d
  }
  return Math.max(0, min)
}

const t1 = new Vector3(), t2 = new Vector3(), a0 = new Vector3(), a1 = new Vector3(), a2 = new Vector3(), dd = new Vector3()
function sample(recipe: Recipe, d: Vector3, detail: boolean, p: Vector3, n: Vector3) {
  t1.set(d.y, d.z, d.x).cross(d).normalize()
  t2.crossVectors(d, t1)
  const e = 0.011
  recipe.surface(d, p, detail)
  recipe.surface(dd.copy(d).addScaledVector(t1, e).normalize(), a0, detail)
  recipe.surface(dd.copy(d).addScaledVector(t2, e).normalize(), a1, detail)
  n.crossVectors(a0.sub(p), a1.sub(p)).normalize()
  if (n.dot(d) < 0) n.negate()
}

export function buildBody(recipe: Recipe, detail: number, cells: number): Body {
  const cellSites = sites(cells, 7, 0.62), hairSites = sites(cells * 4, 19, 0.2)
  const ico = new IcosahedronGeometry(1, detail)
  const src = ico.getAttribute('position').array as Float32Array

  // Shared point cache: neighbouring triangles and shards reuse the costly surface evaluation.
  const lookup = new Map<number, number>()
  const Q: number[] = [], P: number[] = [], N: number[] = [], C: number[] = [], H: number[] = []
  const q = new Vector3(), dir = new Vector3(), p = new Vector3(), n = new Vector3(), col = new Color()
  const point = (v: P3) => {
    q.set(v[0], v[1], v[2]).normalize()
    const key = Math.round((q.x + 1) * 5e4) * 1e10 + Math.round((q.y + 1) * 5e4) * 1e5 + Math.round((q.z + 1) * 49999)
    let i = lookup.get(key)
    if (i !== undefined) return i
    i = P.length / 3
    lookup.set(key, i)
    bend(q.x, q.y, q.z, dir)
    sample(recipe, dir, true, p, n)
    recipe.paint(dir, p, col)
    Q.push(q.x, q.y, q.z); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(col.r, col.g, col.b)
    H.push(border(q, hairSites))
    return i
  }

  // Cut every triangle along the cell borders.
  const polys: number[][][] = cellSites.map(() => [])
  const score: number[][] = [new Array(cells), new Array(cells), new Array(cells)]
  for (let t = 0; t < src.length; t += 9) {
    const tri: P3[] = [[src[t], src[t + 1], src[t + 2]], [src[t + 3], src[t + 4], src[t + 5]], [src[t + 6], src[t + 7], src[t + 8]]]
    const near: number[] = []
    const top = [-2, -2, -2]
    for (let k = 0; k < 3; k++) for (let j = 0; j < cells; j++) {
      const s = cellSites[j], v = tri[k]
      const x = (score[k][j] = v[0] * s.x + v[1] * s.y + v[2] * s.z)
      if (x > top[k]) top[k] = x
    }
    const margin = 2.2 / detail
    for (let j = 0; j < cells; j++) if (top[0] - score[0][j] < margin || top[1] - score[1][j] < margin || top[2] - score[2][j] < margin) near.push(j)
    for (const i of near) {
      let poly: P3[] = tri
      for (const j of near) {
        if (i === j || poly.length < 3) continue
        const a = cellSites[i], b = cellSites[j], nx = a.x - b.x, ny = a.y - b.y, nz = a.z - b.z
        const next: P3[] = []
        for (let k = 0; k < poly.length; k++) {
          const u = poly[k], w = poly[(k + 1) % poly.length]
          const du = u[0] * nx + u[1] * ny + u[2] * nz, dw = w[0] * nx + w[1] * ny + w[2] * nz
          if (du >= 0) next.push(u)
          if (du > 0 !== dw > 0 && du !== 0 && dw !== 0) {
            const f = du / (du - dw)
            next.push([u[0] + (w[0] - u[0]) * f, u[1] + (w[1] - u[1]) * f, u[2] + (w[2] - u[2]) * f])
          }
        }
        poly = next
      }
      if (poly.length < 3) continue
      const ids = poly.map(point).filter((v, k, all) => v !== all[(k + 1) % all.length])
      if (ids.length >= 3) polys[i].push(ids)
    }
  }
  ico.dispose()

  const pos: number[] = [], nor: number[] = [], rgb: number[] = [], tag: number[] = [], index: number[] = []
  const shards: Shard[] = []
  const th = recipe.thickness
  // tag = shard, distance to border, distance to hairline, surface kind (0 glaze, 1 broken face, 2 stud)
  const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, shard: number, e: number, h: number, kind: number) => {
    pos.push(x, y, z); nor.push(nx, ny, nz); rgb.push(r, g, b); tag.push(shard, e, h, kind)
    return pos.length / 3 - 1
  }
  const face = new Vector3(), ea = new Vector3(), eb = new Vector3()
  for (let i = 0; i < cells; i++) {
    const outer = new Map<number, number>(), inner = new Map<number, number>(), edge = new Map<number, number>()
    const center = new Vector3(), normal = new Vector3()
    for (const poly of polys[i]) for (const id of poly) if (!outer.has(id)) {
      const k = id * 3
      const e = border(q.set(Q[k], Q[k + 1], Q[k + 2]), cellSites, i)
      edge.set(id, e)
      const px = P[k], py = P[k + 1], pz = P[k + 2], nx = N[k], ny = N[k + 1], nz = N[k + 2]
      outer.set(id, vert(px, py, pz, nx, ny, nz, C[k], C[k + 1], C[k + 2], i, e, H[id], 0))
      const f = 0.93 + 0.07 * Math.sin(px * 31 + py * 27) * Math.sin(pz * 29 - py * 17)
      inner.set(id, vert(px - nx * th, py - ny * th, pz - nz * th, -nx, -ny, -nz, recipe.inner.r * f, recipe.inner.g * f, recipe.inner.b * f, i, 1, 1, 1))
      center.add(ea.set(px, py, pz)); normal.add(ea.set(nx, ny, nz))
    }
    center.divideScalar(outer.size || 1); normal.normalize()
    let radius = 0
    for (const id of outer.keys()) radius = Math.max(radius, Math.hypot(P[id * 3] - center.x, P[id * 3 + 1] - center.y, P[id * 3 + 2] - center.z))
    for (const poly of polys[i]) {
      for (let k = 1; k < poly.length - 1; k++) {
        index.push(outer.get(poly[0])!, outer.get(poly[k])!, outer.get(poly[k + 1])!)
        index.push(inner.get(poly[0])!, inner.get(poly[k + 1])!, inner.get(poly[k])!)
      }
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length]
        if (edge.get(a)! > 2e-5 || edge.get(b)! > 2e-5) continue
        const A = a * 3, B = b * 3
        ea.set(P[B] - P[A], P[B + 1] - P[A + 1], P[B + 2] - P[A + 2])
        eb.set(N[A], N[A + 1], N[A + 2])
        face.crossVectors(ea, eb).normalize()
        const w = recipe.wall, m = recipe.inner
        const oa = vert(P[A], P[A + 1], P[A + 2], face.x, face.y, face.z, w.r, w.g, w.b, i, 1, 1, 1)
        const ob = vert(P[B], P[B + 1], P[B + 2], face.x, face.y, face.z, w.r, w.g, w.b, i, 1, 1, 1)
        const ia = vert(P[A] - N[A] * th, P[A + 1] - N[A + 1] * th, P[A + 2] - N[A + 2] * th, face.x, face.y, face.z, m.r, m.g, m.b, i, 1, 1, 1)
        const ib = vert(P[B] - N[B] * th, P[B + 1] - N[B + 1] * th, P[B + 2] - N[B + 2] * th, face.x, face.y, face.z, m.r, m.g, m.b, i, 1, 1, 1)
        index.push(oa, ia, ob, ob, ia, ib)
      }
    }
    shards.push({ center, normal, radius })
  }

  // Studs. The fracture lives in the un-bent domain, so invert bend() with a few fixed point steps.
  const roundStud = new SphereGeometry(1, 9, 7), partStud = new SphereGeometry(1, 28, 18), hardStud = new OctahedronGeometry(1, 0)
  const m4 = new Matrix4(), quat = new Quaternion(), up = new Vector3(), side = new Vector3(), v = new Vector3()
  for (const stud of recipe.studs) {
    q.copy(stud.dir)
    for (let k = 0; k < 6; k++) { bend(q.x, q.y, q.z, dir); q.add(v.copy(stud.dir).sub(dir)).normalize() }
    let cell = 0, best = -2
    cellSites.forEach((s, i) => { const x = q.dot(s); if (x > best) { best = x; cell = i } })
    sample(recipe, stud.dir, false, p, n)
    recipe.surface(stud.dir, p, true)
    p.addScaledVector(n, -stud.sink)
    up.set(0, 1, 0).addScaledVector(n, -n.y)
    if (up.lengthSq() < 0.01) up.set(1, 0, 0).addScaledVector(n, -n.x)
    up.normalize(); side.crossVectors(up, n)
    if (!stud.round) { const s = Math.sin(p.x * 91), c = Math.cos(p.x * 91); v.copy(side); side.multiplyScalar(c).addScaledVector(up, s); up.multiplyScalar(c).addScaledVector(v, -s) }
    quat.setFromRotationMatrix(m4.makeBasis(side, up, n))
    const part = stud.round && Math.max(stud.size.x, stud.size.y) > 0.06 // bells and feet, not seeds
    const g = part ? partStud : stud.round ? roundStud : hardStud
    const gp = g.getAttribute('position'), gn = g.getAttribute('normal'), base = pos.length / 3
    for (let k = 0; k < gp.count; k++) {
      v.fromBufferAttribute(gp, k)
      if (stud.round && !part) { const taper = 1 - 0.38 * smooth(-0.2, 1, v.y); v.x *= taper; v.z *= taper }
      v.multiply(stud.size).applyQuaternion(quat).add(p)
      ea.fromBufferAttribute(gn, k).divide(stud.size).normalize().applyQuaternion(quat)
      vert(v.x, v.y, v.z, ea.x, ea.y, ea.z, stud.color.r, stud.color.g, stud.color.b, cell, 1, 1, 2)
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) index.push(base + g.index.getX(k))
    else for (let k = 0; k < gp.count; k++) index.push(base + k)
  }
  roundStud.dispose(); partStud.dispose(); hardStud.dispose()

  const shell = new BufferGeometry()
  shell.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  shell.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  shell.setAttribute('color', new BufferAttribute(new Float32Array(rgb), 3))
  shell.setAttribute('aTag', new BufferAttribute(new Float32Array(tag), 4))
  shell.setIndex(index)

  const core = closed(recipe, detail, th * 1.12, cellSites)
  const pick = closed(recipe, 9, 0, null)
  const crown = recipe.crown ? buildCrown(recipe) : null
  return { shell, core, crown, pick, shards, dispose() { shell.dispose(); core.dispose(); pick.dispose(); crown?.dispose() } }
}

/** A sealed skin at `inset` below the surface. With sites it also knows where the cracks above it run. */
function closed(recipe: Recipe, detail: number, inset: number, list: Vector3[] | null) {
  const ico = new IcosahedronGeometry(1, detail), src = ico.getAttribute('position')
  const seen = new Map<number, number>(), pos: number[] = [], nor: number[] = [], edge: number[] = [], index: number[] = []
  const q = new Vector3(), d = new Vector3(), p = new Vector3(), n = new Vector3()
  for (let i = 0; i < src.count; i++) {
    q.fromBufferAttribute(src, i).normalize()
    const key = Math.round((q.x + 1) * 5e3) * 1e8 + Math.round((q.y + 1) * 5e3) * 1e4 + Math.round((q.z + 1) * 4999)
    let id = seen.get(key)
    if (id === undefined) {
      id = pos.length / 3; seen.set(key, id)
      if (list) bend(q.x, q.y, q.z, d); else d.copy(q)
      sample(recipe, d, false, p, n)
      p.addScaledVector(n, -inset)
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z)
      if (list) edge.push(border(q, list))
    }
    index.push(id)
  }
  ico.dispose()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  if (list) g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 1))
  g.setIndex(index)
  return g
}

/** Two rings of sepals plus a cut stem. */
function buildCrown(recipe: Recipe) {
  const rnd = random(5), pos: number[] = [], rgb: number[] = [], index: number[] = []
  const d = new Vector3(), p = new Vector3(), c = new Color()
  const heightAt = (radius: number, az: number) => {
    for (let phi = 0; phi < 1.6; phi += 0.02) {
      recipe.surface(d.set(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az)), p, false)
      if (Math.hypot(p.x, p.z) >= radius) return p.y
    }
    return p.y
  }
  const light = new Color('#b4dc62'), mid = new Color('#5fa83a'), dark = new Color('#2f7a32')
  const L = 18, W = 8
  const leaf = (az: number, length: number, width: number, lift: number, raise: number) => {
    const base = pos.length / 3, ca = Math.cos(az), sa = Math.sin(az), twist = (rnd() - 0.5) * 0.3
    for (let i = 0; i <= L; i++) {
      const t = i / L, r = 0.03 + length * t
      const w = width * 1.75 * Math.pow(t + 0.05, 0.55) * Math.pow(1.0001 - t, 0.8)
      const y = heightAt(r, az) + raise + lift * Math.pow(t, 2.4)
      for (let j = 0; j <= W; j++) {
        const s = (j / W) * 2 - 1, ripple = 0.012 * Math.sin(t * 17 + s * 2) * Math.abs(s)
        const off = s * w + twist * t * t * 0.2
        pos.push(ca * r - sa * off, y + w * (0.42 * s * s) + ripple + s * twist * 0.12 * t, sa * r + ca * off)
        const rib = Math.exp(-((s * w) ** 2) / 0.00012), vein = 0.5 + 0.5 * Math.cos((t * 7 - Math.abs(s) * 1.1) * Math.PI * 2)
        c.copy(dark).lerp(mid, 0.35 + 0.65 * smooth(0, 0.8, t)).lerp(light, Math.max(rib * 0.65, 0.2 * vein * vein, 0.45 * smooth(0.75, 1, t)))
        rgb.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < L; i++) for (let j = 0; j < W; j++) {
      const k = base + i * (W + 1) + j
      index.push(k, k + 1, k + W + 1, k + 1, k + W + 2, k + W + 1)
    }
  }
  for (let i = 0; i < 7; i++) leaf((i / 7) * 6.283 + 0.35 + rnd() * 0.2, 0.62 + rnd() * 0.12, 0.125, 0.1 + rnd() * 0.16, 0.03)
  for (let i = 0; i < 5; i++) leaf((i / 5) * 6.283 + 0.8 + rnd() * 0.3, 0.4 + rnd() * 0.08, 0.1, 0.2 + rnd() * 0.12, 0.065)
  const y0 = heightAt(0.01, 0), base = pos.length / 3, S = 12, R = 9
  for (let i = 0; i <= R; i++) {
    const t = Math.min(1, i / (R - 1)), rad = i === R ? 0.0001 : 0.052 + 0.05 * Math.exp(-t * 7) + 0.014 * smooth(0.8, 1, t)
    const bx = 0.13 * t * t, by = y0 + 0.02 + 0.37 * t
    for (let j = 0; j <= S; j++) {
      const a = (j / S) * 6.2832
      pos.push(bx + Math.cos(a) * rad, by - Math.cos(a) * rad * 0.35 * t, Math.sin(a) * rad)
      c.copy(mid).lerp(light, i === R ? 1 : 0.25 + 0.5 * t); rgb.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) {
    const k = base + i * (S + 1) + j
    index.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(rgb), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
