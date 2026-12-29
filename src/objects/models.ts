import {Color,Vector3} from 'three'
import type {Worry} from '../contract'
import {recipes,type Recipe} from '../toy/shapes'
import {alarm} from './alarm'
import {limit} from './limit'
import {heart} from './heart'

export interface Design {
  half: [number,number,number]
  power:number
  color:string
  edge:string
  filling:string
  /** Tint of dents and swirls in the filling. Defaults to `color`. */
  deep?:string
  /** Sparkle inside the filling, 0 to 1. */
  glitter?:number
  shape?:(p:Vector3)=>void
  draw:(ctx:CanvasRenderingContext2D)=>void
}
const designs={limit,alarm,heart}
function clockParts():Recipe['studs'] {
  const parts:Recipe['studs']=[]
  function part(x:number,y:number,w:number,h:number,depth:number,lift:number,color:string){
    parts.push({dir:new Vector3(x,y,0).normalize(),size:new Vector3(w,h,depth),sink:-lift,color:new Color(color),round:true})
  }
  for(const sign of [-1,1]){
    part(sign*.59,.81,.075,.075,.19,.025,'#a87545')
    part(sign*.59,.81,.265,.265,.15,.19,'#ffb52e')
    part(sign*.59,.81,.066,.066,.055,.33,'#6a4640')
    part(sign*.48,-.88,.106,.106,.195,.1,'#224451')
  }
  part(0,1,.13,.1,.065,.09,'#ffc76e')
  return parts
}
export function label(key:Worry){
  const c=document.createElement('canvas')
  c.width=key==='limit'?1200:512
  c.height=key==='limit'?384:512
  const ctx=c.getContext('2d')!
  ctx.textAlign='center'
  designs[key].draw(ctx)
  return c
}
export function objectRecipe(key:Worry):Recipe{
  const spec=designs[key], base=key==='heart'?recipes.ice():recipes.chocolate()
  const [w,h,z]=spec.half,n=spec.power
  const face=new Color(spec.color),edge=new Color(spec.edge)
  return {...base, yaw:key==='limit'?-.045:-.11, crown:false, studs:key==='alarm'?clockParts():[],
    floor:key==='alarm'?-1:key==='heart'?-1.18:-h-.03,
    notice:key==='limit',bells:key==='alarm',
    surface(d,out){
      const r=(Math.abs(d.x)**n+Math.abs(d.y)**n+Math.abs(d.z)**n)**(-1/n)
      out.set(w*d.x*r,h*d.y*r,z*d.z*r)
      spec.shape?.(out)
      return out
    },
    paint(_,p,out){return out.copy(edge).lerp(face,Math.min(1,Math.max(0,p.z/z+.32)))},
    shadow:key==='heart'?new Color('#9a3357'):base.shadow,wall:edge,inner:face,crumb:face,bodyRadius:()=>w,
    shell:{...base.shell,...(key==='limit'?{clearcoat:.04,roughness:.82}:{}),rim:face.clone().multiplyScalar(.12),crack:edge},
    core:{...base.core,color:new Color(spec.filling),glitter:spec.glitter,deep:key==='limit'?new Color('#00ad70'):new Color(spec.deep??spec.color),rim:new Color('#fff6da').multiplyScalar(.28)},
  }
}
