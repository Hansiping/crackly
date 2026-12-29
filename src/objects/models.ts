import {Color,Vector3} from 'three'
import type {Worry} from '../contract'
import {recipes,type Recipe} from '../toy/shapes'
import {alarm} from './alarm'
import {ticket} from './ticket'

export interface Design {
  half: [number,number,number]
  power:number
  color:string
  edge:string
  filling:string
  shape?:(p:Vector3)=>void
  draw:(ctx:CanvasRenderingContext2D)=>void
}
const escape:Design={
  half:[.88,.81,.45], power:8, color:'#ff5865',edge:'#92253d',filling:'#fff3ce',
  shape(p){const taper=1-.18*(p.z+.45);p.x*=taper;p.y*=taper},
  draw(ctx){
    ctx.fillStyle='#fff8e5'
    ctx.font='bold 154px Arial'
    ctx.fillText('Esc',256,310)
  }
}
const designs={escape,alarm,ticket}
export function label(key:Worry){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const ctx=c.getContext('2d')!
  ctx.textAlign='center'
  designs[key].draw(ctx)
  return c
}
export function objectRecipe(key:Worry):Recipe{
  const spec=designs[key], base=recipes.chocolate()
  const [w,h,z]=spec.half,n=spec.power
  const face=new Color(spec.color),edge=new Color(spec.edge)
  return {...base, yaw:-.14, crown:false, studs:[],floor:-h-.03,
    surface(d,out){
      const r=(Math.abs(d.x)**n+Math.abs(d.y)**n+Math.abs(d.z)**n)**(-1/n)
      out.set(w*d.x*r,h*d.y*r,z*d.z*r)
      spec.shape?.(out)
      return out
    },
    paint(_,p,out){return out.copy(edge).lerp(face,Math.min(1,Math.max(0,p.z/z+.32)))},
    wall:edge,inner:face,crumb:face,bodyRadius:()=>w,
    shell:{...base.shell,rim:face.clone().multiplyScalar(.12),crack:edge},
    core:{...base.core,color:new Color(spec.filling),deep:face,rim:new Color('#fff6da').multiplyScalar(.28)},
  }
}
