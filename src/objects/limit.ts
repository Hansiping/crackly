import type {Design} from './models'

// Typeset just the notice. No screenshot or live billing links are embedded.
export const limit:Design={
  half:[1.24,.397,.148],power:10,color:'#fff6ef',edge:'#dd8862',filling:'#60f6aa',
  draw(ctx){
    ctx.textAlign='left'
    ctx.font='700 51px Arial, sans-serif'
    ctx.fillStyle='#bc3b00'
    const lines=[
      "You’ve hit your usage limit. Upgrade to Pro",
      "(https://chatgpt.com/explore/pro), visit https://",
      "chatgpt.com/settings/usage to purchase more",
      "credits or try again at 1:33 PM."
    ]
    lines.forEach((line,i)=>{
      const y=110+63*i
      ctx.fillText(line,74,y,1060)
      const mark=(start:number,end:number)=>{
        const x=(j:number)=>ctx.measureText(line.slice(0,j)).width*Math.min(1,1060/ctx.measureText(line).width)
        ctx.fillRect(74+x(start),y+6,x(end)-x(start),3)
      }
      if(i===1){mark(1,line.indexOf(')'));mark(line.lastIndexOf('https'),line.length)}
      if(i===2)mark(0,line.indexOf(' '))
    })
  }
}
