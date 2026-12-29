import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { createToy } from '../../src/toy/engine'
import { label } from '../../src/objects/models'
import { textPrint } from '../../src/print'
import { random } from '../../src/toy/shapes'
import type { Flavor, ToyEvent, Worry } from '../../src/contract'
import { cues, FPS, H, linear, TICKS, W, type Key, type Pose, type Sample } from '../timeline'

/** Vertical field of view of the film camera. Matches the app's own lens on a 4:5 stage. */
export const FOV = 30.2
const APP_FOV = MathUtils.radToDeg(2 * Math.atan(1.4 / Math.hypot(1.55, 6.3)))
const isWorry = (k: string): k is Worry => k === 'limit' || k === 'alarm' || k === 'heart'

/** Aims a camera with a thin lens: jittering `lens` while the focus plane stays put gives real depth of field. */
export function aimCamera(c: PerspectiveCamera, pose: Pose, s: Sample, aperture: number, area: [number, number, number, number], origin = new Vector3(), scale = 1) {
  const az = MathUtils.degToRad(pose.az), el = MathUtils.degToRad(pose.el), look = new Vector3(...pose.look)
  c.up.set(0, 1, 0)
  c.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(pose.dist).add(look)
  c.lookAt(look); c.updateMatrixWorld()
  const right = new Vector3().setFromMatrixColumn(c.matrixWorld, 0), up = new Vector3().setFromMatrixColumn(c.matrixWorld, 1)
  // Focus on the front of the toy rather than its centre.
  const focus = pose.dist - .45 * scale, dx = s.lens[0] * aperture, dy = s.lens[1] * aperture
  const px = H / 2 / Math.tan(MathUtils.degToRad(FOV / 2)) / focus
  c.position.addScaledVector(right, dx).addScaledVector(up, dy).sub(origin).divideScalar(scale)
  c.near = .3; c.far = 60; c.fov = FOV; c.aspect = W / H
  c.setViewOffset(W, H, area[0] - dx * px + s.jitter[0], area[1] + dy * px + s.jitter[1], area[2], area[3])
}

export interface TakeSpec { toy: string; from: number; seed: number; at: number[]; warmup: number; press: Key[]; speed: Key[]; print?: boolean }
export interface Hit { take: string; event: ToyEvent; t: number }

/** One continuous performance of the production toy, stepped in fixed ticks. Seeking back replays it from the start. */
export class Take {
  engine: any
  tick = -1
  private pressed = false
  readonly start: number
  constructor(readonly name: string, readonly spec: TakeSpec, private host: HTMLElement, readonly size: [number, number], private log: (hit: Hit) => void) {
    this.start = Math.round(spec.from * FPS) * TICKS
  }
  get canvas(): HTMLCanvasElement { return this.engine.film.renderer.domElement }
  private open() {
    this.engine?.dispose()
    const box = document.createElement('div')
    box.style.cssText = `width:${this.size[0]}px;height:${this.size[1]}px`
    this.host.append(box)
    const seeded = random(this.spec.seed), native = Math.random
    Math.random = seeded // the engine draws one seed for its shards
    try {
      const { toy } = this.spec, worry = isWorry(toy) ? toy : undefined
      const engine: any = createToy(box, worry ? 'strawberry' : toy as Flavor, e => this.log({ take: this.name, event: e, t: this.tick / TICKS / FPS }), { manual: true, quality: 'high' })
      const key = engine.film.lights.key
      key.shadow.map?.dispose(); key.shadow.map = null
      key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7
      // Same calls, same order as show() and paint() in src/main.tsx.
      const base = worry && worry !== 'heart' ? label(worry) : null
      engine.setPrint(this.spec.print ? textPrint(cues.app.text, base) : base)
      if (worry) engine.reset('strawberry', worry)
      this.engine = engine
    } finally { Math.random = native }
    this.pressed = false
    this.tick = this.start
    this.engine.advance(this.spec.warmup)
  }
  seek(tick: number) {
    if (this.tick < 0 || tick < this.tick) this.open()
    while (this.tick < tick) {
      const t = this.tick / TICKS / FPS, { at, press, speed } = this.spec, p = linear(press, t)
      if (p > 0 || this.pressed) {
        // Fingers are given in the app's own stage coordinates, so aim through the app's own camera.
        const c = this.engine.film.camera as PerspectiveCamera
        c.clearViewOffset(); c.position.set(0, 1.55, 6.3); c.fov = APP_FOV; c.aspect = 1; c.lookAt(0, .03, 0); c.updateProjectionMatrix()
        // aim() reads a uniform that only render() refreshes. Refresh it every tick, or a replay would drift from a straight run.
        this.engine.film.sync()
        this.engine.squeeze(at[0], at[1], p)
        this.pressed = p > 0
      }
      this.engine.advance(linear(speed, t) / FPS / TICKS)
      this.tick++
    }
  }
  render(pose: Pose, s: Sample, aperture: number, area: [number, number, number, number] = [0, 0, W, H], origin?: Vector3, scale = 1) {
    aimCamera(this.engine.film.camera, pose, s, aperture, area, origin, scale)
    this.engine.render()
    return this.canvas
  }
  close() { this.engine?.dispose(); this.engine = undefined; this.tick = -1 }
}
