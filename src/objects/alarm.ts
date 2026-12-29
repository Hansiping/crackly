import type {Design} from './models'
export const alarm:Design={
  half:[.81,.81,.43],power:2,color:'#33bcb9',edge:'#155563',filling:'#fff2ca',
  draw(ctx){
    ctx.translate(256,222)
    function disc(r:number,c:string){
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()
    }
    disc(231,'#b87636');disc(225,'#ffdd90');disc(216,'#143740');disc(209,'#fff6d7')
    ctx.lineCap='round'
    function line(x:number,y:number,w:number,color='#153a46'){
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x,y);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke()
    }
    for(let i=1;i<=60;i++){
      ctx.rotate(Math.PI/30);ctx.save();ctx.translate(0,-193);line(0,i%5?7:14,i%5?2:6);ctx.restore()
      if(i%5===0){
        ctx.save();ctx.translate(0,-152);ctx.rotate(-i*Math.PI/30)
        ctx.font='bold 36px Georgia';ctx.fillStyle='#153a46';ctx.fillText(String(i/5),0,12);ctx.restore()
      }
    }
    line(-51,88,21);line(0,-125,13);line(111,-64,6,'#e23d36')
    disc(17,'#df5336');disc(7,'#ffdb82')
  }
}
