import {
  BackSide, BoxGeometry, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, SRGBColorSpace,
  type WebGLRenderer,
} from 'three'

/** A small photo studio: big overhead softbox, window key light, pink bounce. Baked once, never downloaded. */
export function bakeStudio(renderer: WebGLRenderer) {
  const room = new Scene()
  const box = new BoxGeometry(1, 1, 1), plane = new PlaneGeometry(1, 1)
  const mats: MeshBasicMaterial[] = []
  const mat = (color: string, power: number, side: typeof BackSide | 0 = 0) => {
    const m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side })
    mats.push(m); return m
  }
  const wall = new Mesh(box, mat('#f3d9dc', 0.55, BackSide)); wall.scale.set(20, 14, 20); room.add(wall)
  const floor = new Mesh(plane, mat('#ffb9c0', 0.5)); floor.scale.set(20, 20, 1); floor.rotation.x = -Math.PI / 2; floor.position.y = -4; room.add(floor)
  const lamp = (x: number, y: number, z: number, w: number, h: number, color: string, power: number) => {
    const m = new Mesh(plane, mat(color, power)); m.position.set(x, y, z); m.scale.set(w, h, 1); m.lookAt(0, 0, 0); room.add(m)
  }
  lamp(-1, 6.5, 1, 7, 5, '#fffaf2', 5)
  // Four panes read as a window in the highlight.
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lamp(-6.4 + i * 1.75, 2.4 + j * 2.1, 5.2 + i * 1.1, 1.75, 1.85, '#ffffff', 30)
  lamp(7.5, 1.5, 2.5, 1.6, 6, '#fff1ea', 9)
  lamp(5, 2, -7, 5, 4, '#ffd9ec', 4)
  lamp(-7, 0, -5, 3, 5, '#e8f0ff', 3)
  const gen = new PMREMGenerator(renderer)
  const target = gen.fromScene(room, 0.012)
  gen.dispose(); box.dispose(); plane.dispose(); mats.forEach(m => m.dispose())
  return target
}

export function lightRig(scene: Scene, mapSize: number) {
  const key = new DirectionalLight('#fff3e6', 1.9)
  key.position.set(-2.6, 5.2, 3.4)
  key.castShadow = true
  key.shadow.mapSize.set(mapSize, mapSize)
  const c = key.shadow.camera
  c.left = c.bottom = -2.1; c.right = c.top = 2.1; c.near = 1; c.far = 12
  key.shadow.radius = 5; key.shadow.normalBias = 0.035; key.shadow.bias = -0.0006
  const fill = new HemisphereLight('#fff6f2', '#ffb0bd', 0.55)
  scene.add(key, fill)
  return { key, dispose() { key.shadow.map?.dispose(); key.dispose(); fill.dispose() } }
}

/** Soft occlusion pool directly under the toy plus the real cast shadow. */
export function table() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (let i = 0; i <= 8; i++) { const t = i / 8; g.addColorStop(t, `rgba(255,255,255,${(Math.pow(1 - t, 1.9)).toFixed(3)})`) }
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace
  const plane = new PlaneGeometry(1, 1)
  const poolMaterial = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.62 })
  const pool = new Mesh(plane, poolMaterial)
  pool.rotation.x = -Math.PI / 2; pool.renderOrder = -2
  const castMaterial = new ShadowMaterial({ opacity: 0.2, depthWrite: false })
  const cast = new Mesh(plane, castMaterial)
  cast.rotation.x = -Math.PI / 2; cast.scale.setScalar(9); cast.receiveShadow = true; cast.renderOrder = -1
  return {
    pool, cast,
    tint(c: Color, y: number) { poolMaterial.color.copy(c); castMaterial.color.copy(c); pool.position.y = y + 0.002; cast.position.y = y },
    dispose() { map.dispose(); plane.dispose(); poolMaterial.dispose(); castMaterial.dispose() },
  }
}
