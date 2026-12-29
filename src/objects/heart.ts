import type {Design} from './models'
export const heart:Design={
  half:[1,.87,.62],power:2,color:'#ff457b',edge:'#b81760',filling:'#ff80ab',
  shape(p){
    const x=Math.hypot(p.x,.06)
    p.y+=.53*Math.sqrt(x)-.387
    p.x*=.92+.23*p.y
    p.z*=1-.14*Math.exp(-x*7)
  },
  draw(){}
}
