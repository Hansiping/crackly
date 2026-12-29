import type {Design} from './models'
export const ticket:Design={
  half:[1.08,.61,.24],power:9,color:'#ffbd4e',edge:'#ca5741',filling:'#fff2a5',
  shape(p){p.x*=1-.135*Math.exp(-((p.y/.14)**2))},
  draw(ctx){
    ctx.fillStyle='#732445';ctx.font='bold 89px Arial';ctx.fillText('ADMIT 1',256,229)
    for(let i=0;i<47;i++)ctx.fillRect(72+i*8,275,2+(i*7)%5,83)
  }
}
