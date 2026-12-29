import type {Design} from './models'
export const alarm:Design={
  half:[.85,.85,.44],power:2,color:'#36bdbf',edge:'#116574',filling:'#e1fbff',
  draw(ctx){
    ctx.translate(256,237)
    ctx.beginPath();ctx.arc(0,0,223,0,2*Math.PI);ctx.fillStyle='#fff5cd';ctx.fill()
    ctx.lineCap='round'
    function line(x:number,y:number,w:number,color='#253749'){
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x,y);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke()
    }
    for(let i=0;i<12;i++){
      ctx.rotate(Math.PI/6);ctx.save();ctx.translate(0,-192);line(0,19,12);ctx.restore()
    }
    line(-86,57,24);line(0,-136,16);line(101,-58,8,'#e23d36')
    ctx.beginPath();ctx.arc(0,0,19,0,2*Math.PI);ctx.fillStyle='#e23d36';ctx.fill()
  }
}
