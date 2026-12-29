import { Color, GLSL3, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector3, WebGLRenderer } from 'three'
import { clamp, cues, H, inCubic, mix, outCubic, prog, W } from '../timeline'

const MAX = 14
/** Glossy filling floods the frame, then opens (or gathers into six drops). Metaballs by smooth minimum. */
export class Liquid {
  renderer = new WebGLRenderer({ alpha: true, antialias: false, premultipliedAlpha: true })
  private scene = new Scene(); private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private m = new RawShaderMaterial({
    glslVersion: GLSL3, transparent: true, depthTest: false,
    uniforms: { uBlob: { value: Array.from({ length: MAX }, () => new Vector3()) }, uHole: { value: Array.from({ length: MAX }, () => new Vector3()) }, uColor: { value: new Color() }, uDeep: { value: new Color() }, uTime: { value: 0 }, uGap: { value: 90 } },
    vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; out vec4 o;
      uniform vec3 uBlob[${MAX}], uHole[${MAX}], uColor, uDeep; uniform float uTime, uGap;
      float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
      float field(vec2 p){
        p += 13. * vec2(sin(p.y * .011 + uTime * 5.), sin(p.x * .009 - uTime * 4.));
        float a = 1e4, b = 1e4;
        for (int i = 0; i < ${MAX}; i++) {
          if (uBlob[i].z > 0.) a = smin(a, length(p - uBlob[i].xy) - uBlob[i].z, uGap);
          if (uHole[i].z > 0.) b = smin(b, length(p - uHole[i].xy) - uHole[i].z, 90.);
        }
        return max(a, -b);
      }
      float height(vec2 p){
        float d = clamp(-field(p) / 120., 0., 1.);
        float wave = sin(p.x * .0085 + sin(p.y * .006 + uTime * 3.) * 1.8) * sin(p.y * .0075 - uTime * 2.6);
        return sqrt(1. - (1. - d) * (1. - d)) * 95. + wave * 30. * d;
      }
      void main(){
        vec2 p = vec2(gl_FragCoord.x, ${H}. - gl_FragCoord.y);
        float d = field(p), cover = clamp(.5 - d, 0., 1.);
        // Contact shadow under the lip of the liquid.
        float shade = .17 * smoothstep(46., 0., field(p - vec2(-8., 22.))) * (1. - cover);
        if (cover + shade < .003) { o = vec4(0.); return; }
        float h = height(p);
        vec3 n = normalize(vec3(h - height(p + vec2(2., 0.)), height(p + vec2(0., 2.)) - h, 2.6));
        float facing = n.z, light = .5 + .5 * dot(n, normalize(vec3(-.5, .75, .6)));
        vec3 c = mix(uDeep, uColor, smoothstep(.18, .8, light));
        c += uColor * .10 * pow(1. - facing, 1.5);
        vec3 r = reflect(vec3(0., 0., -1.), n);
        // The studio's four-pane window and the overhead softbox.
        vec2 w = (r.xy - vec2(-.55, .56)) / vec2(.2, .23), pane = smoothstep(vec2(1.05), vec2(.9), abs(w)) * smoothstep(vec2(.03), vec2(.1), abs(w));
        c = mix(c, vec3(1.), .85 * pane.x * pane.y);
        c = mix(c, vec3(1.), .30 * smoothstep(.35, .95, r.y) * smoothstep(.98, .5, abs(r.x)));
        c = clamp(c, 0., 1.);
        vec3 s = uDeep * .35;
        o = vec4(c * cover + s * shade, cover + shade);
      }`,
  })
  constructor() { this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.renderer.setClearAlpha(0); this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.m)) }
  /** Returns null when no liquid is on screen. `targets` are the finale's drops: x, y, radius. */
  render(t: number, targets: number[][]) {
    const l = cues.liquid.find(l => t >= l.cover && t < l.clear)
    if (!l) return null
    const u = this.m.uniforms, blobs = u.uBlob.value as Vector3[], holes = u.uHole.value as Vector3[]
    // Shader output goes straight to the canvas, so keep these as display values.
    ;(u.uColor.value as Color).setStyle(l.color).convertLinearToSRGB(); (u.uDeep.value as Color).setStyle(l.deep).convertLinearToSRGB()
    u.uTime.value = t; u.uGap.value = 90
    for (const v of [...blobs, ...holes]) v.set(0, 0, 0)
    const cx = l.from[0] * W, cy = l.from[1] * H
    if (t < l.cut || !l.morph) for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + .7, k = prog(t, l.cover + (i % 4) * .025, l.cut - .02), far = i ? 420 + (i % 3) * 130 : 0
      const e = inCubic(k) * .45 + outCubic(k) * .55
      blobs[i].set(cx + Math.cos(a) * far * e, cy + Math.sin(a) * far * 1.15 * e, k <= 0 ? 0 : mix(18, i ? 470 : 760, e))
    }
    if (t >= l.cut && !l.morph) for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + 2.1, k = prog(t, l.cut + (i ? .05 + (i % 4) * .025 : 0), l.clear), far = i ? 380 + (i % 3) * 170 : 0, e = inCubic(k) * .5 + outCubic(k) * .5
      holes[i].set(W * .5 + Math.cos(a) * far * (.35 + .65 * e), H * .52 + Math.sin(a) * far * 1.2 * (.35 + .65 * e), k <= 0 ? 0 : mix(12, i ? 520 : 780, e))
    }
    if (t >= l.cut && l.morph) targets.forEach(([x, y, r, pop], i) => {
      const k = outCubic(prog(t, l.cut - .02, pop + .02)), gone = prog(t, pop, pop + .1)
      const spin = (1 - k) * .5, X = mix(W / 2 + (x - W / 2) * .8, x, k), Y = mix(H / 2 + (y - H / 2) * .8, y, k)
      const dx = X - W / 2, dy = Y - H / 2
      blobs[i].set(W / 2 + dx * Math.cos(spin) - dy * Math.sin(spin), H / 2 + dx * Math.sin(spin) + dy * Math.cos(spin), mix(560, r, k) * (1 - clamp(gone)))
    })
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement
  }
}
