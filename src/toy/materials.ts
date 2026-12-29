import {
  Color, DataTexture, DoubleSide, FloatType, FrontSide, MeshDepthMaterial, MeshPhysicalMaterial, NearestFilter, RGBADepthPacking, RGBAFormat, Vector2, Vector3, Vector4,
  type CanvasTexture, type Material, type WebGLProgramParametersWithUniforms,
} from 'three'
import type { Recipe } from './shapes'

export const DENTS = 4

/** Uniforms shared by every deforming material, so one write per frame moves the whole toy. */
export function softUniforms() {
  return {
    uPrint: { value: null as CanvasTexture | null },
    uRing: {value:0},
    uDrop: { value: 0 },
    uPrinted: { value: false },
    uDent: { value: Array.from({ length: DENTS }, () => new Vector4()) },
    uPush: { value: Array.from({ length: DENTS }, () => new Vector3(0, 0, -1)) },
    uSquash: { value: 0 },
    uLean: { value: new Vector2() },
    uFloor: { value: -1 },
    uFocus: { value: new Vector3(0, 0, 1) },
    uReach: { value: 0 },
    uOoze: { value: 0 },
    uOpen: { value: 0 },
    uLumps: { value: 1 },
  }
}
export type Soft = ReturnType<typeof softUniforms>

const soft = /* glsl */ `
uniform vec4 uDent[${DENTS}];
uniform vec3 uPush[${DENTS}];
uniform float uSquash, uFloor, uDrop;
uniform vec2 uLean;
vec3 squish(vec3 p){
  vec3 q = p;
  vec3 away = normalize(p * vec3(1., .7, 1.) + vec3(0., 0., 1e-4));
  for (int i = 0; i < ${DENTS}; i++) {
    vec3 d = p - uDent[i].xyz;
    float r = dot(d, d) * 4.4;
    float w = uDent[i].w;
    q += uPush[i] * w * exp(-r) + away * w * .3 * r * exp(-r * .72);
  }
  q.y -= uDrop;
  float h = max(0., q.y - uFloor);
  float belly = h * max(0., 2.1 - h);
  q.xz *= 1. + uSquash * (.3 + .38 * belly);
  q.y = uFloor + h * (1. - uSquash);
  q.xz += uLean * h * h;
  return q;
}
void soften(inout vec3 p, inout vec3 n, float amount){
  if (amount <= 0.) return;
  vec3 t = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.)));
  vec3 b = cross(n, t);
  vec3 q = squish(p);
  vec3 m = cross(squish(p + t * .012) - q, squish(p + b * .012) - q);
  n = normalize(mix(n, normalize(m), amount));
  p = mix(p, q, amount);
}`

const shellVertex = /* glsl */ `
varying vec3 vStamp;
uniform vec2 uAxis;
uniform bool uNotice;
uniform float uRing;
attribute vec4 aTag;
uniform highp sampler2D uShards;
varying vec4 vTag;
varying float vCrack;
vec3 spin(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void place(inout vec3 p, inout vec3 n){
  // Project in the undeformed shell frame so each shard carries its own ink.
  float z = dot(p.xz, vec2(-uAxis.y, uAxis.x));
  vStamp = vec3(dot(p.xz, uAxis), p.y * .972 - z * .235, z);
  if(uNotice) vStamp = vec3(p.xy * vec2(.5484,1.713),p.z*4.);
  if(aTag.w>1.5 && p.y>.5) p.x+=uRing;
  int row = int(aTag.x + .5);
  vec4 a = texelFetch(uShards, ivec2(0, row), 0);
  vec4 q = texelFetch(uShards, ivec2(1, row), 0);
  vec4 c = texelFetch(uShards, ivec2(2, row), 0);
  vec4 e = texelFetch(uShards, ivec2(3, row), 0);
  p = a.xyz + spin(q, (p - c.xyz) * c.w);
  n = spin(q, n);
  vCrack = e.x;
  vTag = aTag;
  soften(p, n, 1. - a.w);
}`

const coreVertex = /* glsl */ `
attribute float aEdge;
uniform vec3 uFocus;
uniform float uReach, uOoze, uOpen, uLumps;
varying float vDepth;
varying vec3 vRest;
varying float vHollow;
float swell(vec3 p){
  float a = sin(p.x * 7.3 + sin(p.y * 5.1) * 1.3) * sin(p.y * 6.7 + sin(p.z * 6.) * 1.2) * sin(p.z * 7.9 + 1.);
  float fold = sin(p.y * 13. + p.x * 4.5 + sin(p.x * 4. + p.z * 5.) * 1.6);
  return a * .034 + fold * abs(fold) * .009;
}
void place(inout vec3 p, inout vec3 n){
  vRest = p;
  vHollow = 0.;
  for (int i = 0; i < 4; i++) { vec3 d = p - uDent[i].xyz; vHollow += max(0., uDent[i].w) * exp(-dot(d, d) * 5.5); }
  float near = smoothstep(uReach, uReach - .55, distance(p, uFocus));
  // Filling pushes up through the open cracks, then relaxes into soft folds.
  float seam = exp(-aEdge * aEdge / .0011) * near * uOoze;
  float lump = uOpen * uLumps;
  vec3 t = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.)));
  vec3 b = cross(n, t);
  float s0 = swell(p);
  vec3 g = t * (swell(p + t * .02) - s0) + b * (swell(p + b * .02) - s0);
  vDepth = seam;
  p += n * (seam + (s0 + .03) * lump);
  n = normalize(n - g * 50. * lump);
  soften(p, n, 1.);
}`

const plainVertex = /* glsl */ `void place(inout vec3 p, inout vec3 n){ soften(p, n, 1.); }`

type Patch = { vertex: string; uniforms: Record<string, { value: unknown }>; head?: string; color?: string; light?: string; key: string }

function patch(material: Material, { vertex, uniforms, head = '', color = '', light = '', key }: Patch, depth = false) {
  material.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${soft}\n${vertex}`)
    if (depth) {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 bentNormal = normal; place(transformed, bentNormal);')
      return
    }
    s.vertexShader = s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 bentPosition = position; place(bentPosition, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = bentPosition;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <opaque_fragment>', `${light}\n#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => key + (depth ? '-depth' : '')
  return material
}

const fresnel = 'float facing = saturate(dot(normal, normalize(vViewPosition))); float fres = pow(1. - facing, 3.);'

export interface Skin { surface: MeshPhysicalMaterial; depth: MeshDepthMaterial }
const pair = (surface: MeshPhysicalMaterial, p: Patch): Skin => ({
  surface: patch(surface, p) as MeshPhysicalMaterial,
  depth: patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), p, true) as MeshDepthMaterial,
})

export function shellSkin(recipe: Recipe, shared: Soft, shards: DataTexture): Skin {
  const s = recipe.shell
  const material = new MeshPhysicalMaterial({
    vertexColors: true, roughness: s.roughness, clearcoat: s.clearcoat, clearcoatRoughness: s.clearcoatRoughness,
    envMapIntensity: s.env, transparent: s.glassy, side: FrontSide,
  })
  return pair(material, {
    key: 'shell' + (s.glassy ? '-glass' : ''), vertex: shellVertex,
    uniforms: { ...shared, uNotice:{value:!!recipe.notice}, uAxis: { value: new Vector2(Math.cos(recipe.yaw), Math.sin(recipe.yaw)) }, uShards: { value: shards }, uRim: { value: s.rim }, uCrackTint: { value: s.crack } },
    head: 'uniform sampler2D uPrint; uniform bool uPrinted; varying vec3 vStamp; varying vec4 vTag; varying float vCrack; uniform vec3 uRim, uCrackTint;',
    color: `${s.glassy ? '\n      // Break faces only exist once the ice has cracked.\n      if (vTag.w > .5 && vCrack < .03) discard;' : ''}
      float glaze = step(vTag.w, .5);
      float ink = 0.;
      if (uPrinted) {
        vec2 uvStamp = vStamp.xy / 1.36 + .5;
        vec4 stamp = texture2D(uPrint, uvStamp);
        ink = stamp.a * glaze * smoothstep(.05, .32, vStamp.z)
          * (1. - smoothstep(.47, .5, max(abs(uvStamp.x-.5), abs(uvStamp.y-.5))));
        diffuseColor.rgb = mix(diffuseColor.rgb, stamp.rgb, ink);
      }
      // Bruised lip along the fracture, and hairlines that never fully open.
      float lip = glaze * vCrack * (1. - smoothstep(.0, .022, vTag.y));
      float px = fwidth(vTag.z);
      float hair = glaze * smoothstep(.25, .9, vCrack) * (1. - smoothstep(.0015, .0035 + px, vTag.z)) * .75;
      diffuseColor.rgb = mix(diffuseColor.rgb, uCrackTint, max(lip * .7, hair));`,
    light: `${fresnel}
      outgoingLight += uRim * fres;
      ${s.glassy ? `
      float body = mix(.2, .88, pow(1. - facing, 1.7));
      body = max(body, ink); body = max(body, max(lip * .8, hair));
      if (vTag.w > .5) body = .62;
      diffuseColor.a = saturate(body + dot(totalSpecular + clearcoatSpecularDirect, vec3(.3)));` : ''}`,
  })
}

export function coreSkin(recipe: Recipe, shared: Soft): Skin {
  const c = recipe.core
  const material = new MeshPhysicalMaterial({ color: c.color, roughness: c.roughness, clearcoat: c.clearcoat, clearcoatRoughness: 0.16, envMapIntensity: c.env })
  return pair(material, {
    key: 'core', vertex: coreVertex,
    uniforms: { ...shared, uDeep: { value: c.deep }, uRim: { value: c.rim }, uGlow: { value: c.glow }, uGlitter: { value: c.glitter ?? 0 } },
    head: 'varying float vHollow; varying float vDepth; varying vec3 vRest; uniform vec3 uDeep, uRim; uniform float uGlow, uGlitter;',
    color: `
      float swirl = sin(vRest.y * 8. + sin(vRest.x * 5. + vRest.z * 3.) * 1.8 + vRest.x * 3.);
      diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, .22 * smoothstep(.35, 1., swirl) * (1. - smoothstep(0., .03, vDepth)));
      // Light sinks into a dent and comes back tinted.
      diffuseColor.rgb *= mix(vec3(1.), uDeep, saturate(vHollow * 1.35));`,
    // Cheap translucency: light leaks through thin edges and fills the shaded side.
    light: `${fresnel}
      outgoingLight += uRim * pow(1. - facing, 2.2) + mix(uDeep, diffuseColor.rgb, facing) * uGlow;
      if (uGlitter > 0.) {
        // One flake per cell, each catching the light at its own angle.
        vec3 g = vRest * 21., cell = floor(g);
        vec3 h = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
        float flake = 1. - smoothstep(.06, .27, distance(fract(g), .25 + h * .5));
        float glint = pow(.5 + .5 * sin(h.x * 40. + dot(normal, vec3(17., 13., 9.))), 6.);
        outgoingLight += vec3(1., .9, .94) * flake * step(.45, h.y) * (.2 + 1.5 * glint) * uGlitter;
      }`,
  })
}

export function crownSkin(shared: Soft): Skin {
  const material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35, side: DoubleSide, envMapIntensity: 0.8 })
  const skin = pair(material, {
    key: 'crown', vertex: plainVertex, uniforms: { ...shared, uRim: { value: new Color('#c8ee7a').multiplyScalar(0.18) } },
    head: 'uniform vec3 uRim;', light: `${fresnel} outgoingLight += uRim * fres;`,
  })
  skin.depth.side = DoubleSide
  return skin
}

/** Four texels per shard: position+free, rotation, rest centre+scale, crack amount. */
export function shardTexture(count: number) {
  const t = new DataTexture(new Float32Array(count * 16), 4, count, RGBAFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.generateMipmaps = false
  return t
}
