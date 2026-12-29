import type {Design} from './models'

/*
 * A miniature twin-bell clock. The case is a lathe: `profile` runs from the middle of the
 * glass, over a raised metal bezel, round the enamel body to the back. The dial is painted
 * layer by layer at the depth each layer has on that lathe, so ink and relief stay aligned.
 */
const HALF:Design['half']=[.82,.82,.43]
/** Leaning back a little, like the real thing. It also turns the dial towards the camera. */
const LEAN=.19
/** Puts the feet on the table (floor is at -1 in models.ts). */
const DROP=-.04
/** Same yaw as objectRecipe() and the same projection as shellVertex in toy/materials.ts. */
const YAW=-.11, SPAN=1.36, COS=.972, SIN=.235

const GLASS=.5, BEZEL=.605
// Angle from the front pole, radius, depth. build.ts orients normals by the pole direction, so the
// rise of the bezel must stay below 1/tan(angle) or its inner wall would turn inside out.
const profile:[number,number,number][]=[
  [0,0,.408],[.24,.185,.403],[.48,.36,.385],[.67,GLASS,.36],
  [.76,.528,.369],[.85,.55,.383],[.95,.575,.387],[1.06,BEZEL,.372],[1.17,.635,.343],
  [1.34,.69,.292],[1.55,.755,.2],[1.8,.808,.06],[2.04,.8,-.09],[2.3,.7,-.24],[2.6,.5,-.35],[2.9,.22,-.405],[Math.PI,0,-.415]
]
/** Catmull-Rom through the profile: round everywhere, no polygon rings. */
function lathe(a:number,k:1|2){
  let i=0
  while(i<profile.length-2&&a>profile[i+1][0])i++
  const p1=profile[i],p2=profile[i+1],p0=profile[i-1],p3=profile[i+2]
  const h=p2[0]-p1[0],t=Math.min(1,Math.max(0,(a-p1[0])/h))
  // Mirror across the poles, where radius is odd and depth is even.
  const m1=p0?(p2[k]-p0[k])/(p2[0]-p0[0]):k===1?p2[k]/h:0
  const m2=p3?(p3[k]-p1[k])/(p3[0]-p1[0]):k===1?-p1[k]/h:0
  const t2=t*t,t3=t2*t
  return (2*t3-3*t2+1)*p1[k]+(t3-2*t2+t)*h*m1+(3*t2-2*t3)*p2[k]+(t3-t2)*h*m2
}

function drawClock(ctx:CanvasRenderingContext2D){
  // Twice the default resolution: numerals stay crisp on 3x phones.
  const size=1024
  ctx.canvas.width=ctx.canvas.height=size
  const S=size/SPAN,cy=Math.cos(YAW),sy=Math.sin(YAW),cl=Math.cos(LEAN),sl=Math.sin(LEAN)
  /** Drawing units become toy units (y down) on the plane `depth` in front of the case centre. */
  const layer=(depth:number)=>{
    const map=(x:number,y:number)=>{
      const Y=y*cl+depth*sl+DROP,Z=-y*sl+depth*cl
      const wx=cy*x+sy*Z,wz=-sy*x+cy*Z
      return [size/2+S*wx,size/2-S*(Y*COS-wz*SIN)]
    }
    const o=map(0,0),a=map(1,0),b=map(0,-1)
    ctx.setTransform(a[0]-o[0],a[1]-o[1],b[0]-o[0],b[1]-o[1],o[0],o[1])
  }
  const circle=(r:number,fill:string|CanvasGradient,x=0,y=0)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
  }
  const ring=(r:number,w:number,stroke:string|CanvasGradient)=>{
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke()
  }
  const radial=(x:number,y:number,r0:number,r1:number,...stops:[number,string][])=>{
    const g=ctx.createRadialGradient(x,y,r0,0,0,r1)
    for(const [t,c] of stops)g.addColorStop(t,c)
    return g
  }
  const ink='#102f3a'

  // Bezel: polished brass, lit from the upper left, with a dark seat on both sides.
  layer(.35);circle(.634,'#0b4a50')
  layer(.385)
  circle(.62,'#7a4412')
  const metal=ctx.createLinearGradient(-.45,-.45,.45,.45)
  for(const [t,c] of [[0,'#fffbe0'],[.17,'#ffe07a'],[.36,'#f0b232'],[.52,'#a8650f'],[.64,'#d6952a'],[.8,'#ffd968'],[1,'#fff3bd']] as const)metal.addColorStop(t,c)
  ring(.571,.086,metal)
  ring(.588,.007,'#fff6d2b0');ring(.544,.006,'#8a4f12a0')

  // Dial, sunk below the bezel.
  layer(.357)
  circle(.516,'#3a2110')
  circle(.504,radial(-.12,-.16,.05,.52,[0,'#fffdf4'],[.62,'#fff6de'],[.88,'#f6e3ba'],[1,'#d9b981']))
  ring(.472,.0045,'#102f3a90')
  for(let i=0;i<60;i++){
    ctx.save();ctx.rotate(i*Math.PI/30)
    const hour=i%5===0,w=hour?.017:.006,h=hour?.045:.022
    ctx.fillStyle=hour?ink:'#2c5560';ctx.fillRect(-w/2,-.47,w,h);ctx.restore()
  }
  ctx.textAlign='center';ctx.textBaseline='middle'
  for(let n=1;n<=12;n++){
    const a=n*Math.PI/6
    ctx.save();ctx.translate(Math.sin(a)*.372,-Math.cos(a)*.372);ctx.scale(.001,.001)
    ctx.font='800 100px "Avenir Next","Futura","Trebuchet MS",system-ui,sans-serif'
    ctx.fillStyle=ink;ctx.fillText(String(n),0,6);ctx.restore()
  }
  // Small alarm dial marker, set to seven.
  ctx.save();ctx.rotate(Math.PI*7/6);ctx.beginPath();ctx.moveTo(0,-.3);ctx.lineTo(.021,-.262);ctx.lineTo(-.021,-.262);ctx.closePath()
  ctx.fillStyle='#e4452f';ctx.fill();ctx.restore()

  // Hands float above the dial: a blurred shadow first, then the lacquered metal.
  const hand=(angle:number,length:number,tail:number,w0:number,w1:number,color:string|CanvasGradient,shine:string)=>{
    ctx.save();ctx.rotate(angle)
    const path=()=>{
      ctx.beginPath();ctx.moveTo(-w0*.62,tail);ctx.lineTo(-w1/2,-length+w1/2)
      ctx.arc(0,-length+w1/2,w1/2,Math.PI,0);ctx.lineTo(w0*.62,tail);ctx.arc(0,tail,w0*.62,0,Math.PI);ctx.closePath()
    }
    ctx.shadowColor='#3b210c88';ctx.shadowBlur=11;ctx.shadowOffsetX=6;ctx.shadowOffsetY=10
    path();ctx.fillStyle=color;ctx.fill()
    ctx.shadowColor='transparent'
    ctx.beginPath();ctx.moveTo(-w0*.12,-.05);ctx.lineTo(-w1*.1,-length+w1*.8)
    ctx.lineCap='round';ctx.lineWidth=Math.min(w0,w1)*.22;ctx.strokeStyle=shine;ctx.stroke()
    ctx.restore()
  }
  hand(Math.PI*7/6,.21,.055,.036,.05,ink,'#7fc4c9')
  hand(0,.305,.065,.03,.034,ink,'#7fc4c9')
  hand(Math.PI/3,.33,.11,.012,.008,'#e4352b','#ffb3a0')
  ctx.shadowColor='#3b210c90';ctx.shadowBlur=9;ctx.shadowOffsetX=4;ctx.shadowOffsetY=6
  circle(.043,'#b83a22')
  ctx.shadowColor='transparent'
  circle(.041,radial(-.015,-.018,.002,.044,[0,'#ffb79a'],[.5,'#e8492f'],[1,'#a92a19']))
  circle(.017,radial(-.006,-.007,.001,.018,[0,'#fff6cf'],[1,'#e2a03a']))

  // Glass. The bezel throws a crescent of shade at the top left, the lower rim gathers light.
  layer(.375)
  ctx.save();ctx.beginPath();ctx.arc(0,0,.506,0,Math.PI*2);ctx.clip()
  const shade=ctx.createRadialGradient(.035,.05,.4,.035,.05,.56)
  shade.addColorStop(0,'#4a290e00');shade.addColorStop(.5,'#4a290e26');shade.addColorStop(1,'#4a290e9c')
  circle(.52,shade)
  ctx.lineCap='round'
  for(const [r,a0,a1,w,alpha] of [[.448,3.5,4.42,.036,.62],[.448,4.52,4.64,.036,.5],[.468,.45,1.25,.014,.6]] as const){
    ctx.beginPath();ctx.arc(0,0,r,a0,a1);ctx.lineWidth=w;ctx.strokeStyle=`rgba(255,255,255,${alpha})`;ctx.stroke()
  }
  ctx.restore()
}

export const alarm:Design={
  half:HALF,power:2,color:'#2fb9b2',edge:'#0f6d74',filling:'#ffeec2',deep:'#ffb765',
  shape(p){
    const c=Math.cos(LEAN),s=Math.sin(LEAN),x=p.x/HALF[0],up=p.y/HALF[1],out=p.z/HALF[2]
    // Undo the lean first: bells and feet stay upright and every normal keeps facing outwards.
    const y=up*c-out*s,z=up*s+out*c,flat=Math.hypot(x,y)
    const a=Math.atan2(flat,z),k=lathe(a,1)/(flat||1),depth=lathe(a,2)
    const Y=y*k
    p.x=x*k;p.y=Y*c+depth*s+DROP;p.z=depth*c-Y*s
  },
  draw:drawClock
}
