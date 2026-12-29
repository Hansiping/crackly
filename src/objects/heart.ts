import type {Design} from './models'

/*
 * A plump, exactly mirrored crystal heart. The outline is one smooth closed curve, and towards
 * the middle every slice relaxes into an oval, so the cleft fades out instead of running down
 * the front as a crease. Everything is evaluated once per vertex while building: no shader cost.
 */
const HALF:Design['half']=[1,.87,.6]
const STEPS=720

/** Outline radius by angle, measured from the top. Only half is stored, so both lobes match. */
const outline=(()=>{
  // Right half as three cubics: cleft to lobe, round the shoulder, down to the tip.
  const cubics=[
    [0,.56,.07,.77,.25,.9,.48,.9],
    [.48,.9,.8,.9,1,.68,1,.37],
    [1,.37,1,-.12,.45,-.64,0,-1.2]
  ]
  const curve:[number,number][]=[]
  for(const [ax,ay,bx,by,cx,cy,dx,dy] of cubics)for(let i=0;i<500;i++){
    const t=i/499,s=1-t,a=s*s*s,b=3*s*s*t,c=3*s*t*t,d=t*t*t
    const x=a*ax+b*bx+c*cx+d*dx,y=a*ay+b*by+c*cy+d*dy
    curve.push([Math.atan2(x,y),Math.hypot(x,y)])
  }
  const raw=new Float64Array(STEPS+1)
  let j=0
  for(let i=0;i<=STEPS;i++){
    const a=i/STEPS*Math.PI
    while(j<curve.length-2&&curve[j+1][0]<a)j++
    const [a0,r0]=curve[j],[a1,r1]=curve[j+1]
    raw[i]=r0+(r1-r0)*(a1>a0?Math.min(1,Math.max(0,(a-a0)/(a1-a0))):0)
  }
  // Round the cleft and the tip. The mirrored blur keeps the slope zero at both ends.
  const out=new Float64Array(STEPS+1),reach=80
  for(let i=0;i<=STEPS;i++){
    const sigma=18.5+6.5*Math.cos(i/STEPS*Math.PI)
    let sum=0,weight=0
    for(let k=-reach;k<=reach;k++){
      let n=Math.abs(i+k);if(n>STEPS)n=2*STEPS-n
      const w=Math.exp(-k*k/(2*sigma*sigma));sum+=raw[n]*w;weight+=w
    }
    out[i]=sum/weight
  }
  return out
})()

type P=[number,number,number]
/** Smooth heart for a unit direction. */
function body(x:number,y:number,z:number):P{
  const flat=Math.min(1,Math.hypot(x,y)),a=Math.abs(Math.atan2(x,y))/Math.PI*STEPS
  const i=Math.min(STEPS-1,Math.floor(a)),edge=outline[i]+(outline[i+1]-outline[i])*(a-i)
  const r=.86+(edge-.86)*flat**2.7
  // The lobes swell, the lower half thins towards the tip.
  const X=x*r,Y=y*r,lobe=Math.exp(-((Math.abs(X)-.42)**2)/.16-((Y-.3)**2)/.2)
  return [X,Y,z*HALF[2]*(1+.1*lobe-.16*Math.max(0,-Y)**1.5)]
}

export const heart:Design={
  half:HALF,power:2,color:'#ffc4da',edge:'#ff6ea3',filling:'#ff4f8b',deep:'#ff2f74',glitter:.9,
  shape(p){
    const x=p.x/HALF[0],y=p.y/HALF[1],z=p.z/HALF[2],q=body(x,y,z)
    p.x=q[0];p.y=q[1];p.z=q[2]
  },
  draw(){}
}
