// Downsample immediately. Only the square print is retained in memory.
function blank() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  return c.getContext('2d')!
}

export async function photoPrint(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const ctx = blank()
    const w = img.naturalWidth, h = img.naturalHeight, size = Math.min(w,h)
    ctx.beginPath()
    ctx.roundRect(8,8,496,496,108)
    ctx.clip()
    ctx.drawImage(img,(w-size)/2,(h-size)/2,size,size,8,8,496,496)
    return ctx.canvas
  } finally { URL.revokeObjectURL(url) }
}

export function textPrint(text: string) {
  const ctx = blank()
  const icon = [
    [/加班|工作|老板|work|boss/i,'💼'], [/考试|作业|exam|homework/i,'📚'],
    [/账单|房租|钱|rent|bill/i,'💸'], [/闹钟|早起|周一|monday|alarm/i,'⏰'],
    [/bug|报错/i,'🐛'], [/失恋|分手|breakup/i,'💔'],
  ] as const
  const mark = icon.find(([pattern])=>pattern.test(text))?.[1] ?? '💥'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='150px system-ui'
  ctx.fillText(mark,256,137)
  const chars = Array.from(text)
  const rows = Math.ceil(chars.length/8)
  const width = Math.ceil(chars.length/rows)
  ctx.font='bold 54px system-ui'
  ctx.strokeStyle='#672a35'
  ctx.lineWidth=10
  ctx.lineJoin='round'
  ctx.fillStyle='white'
  for(let i=0;i<rows;i++){
    const line=chars.slice(i*width,(i+1)*width).join('')
    const y=340+(i-(rows-1)/2)*58
    ctx.strokeText(line,256,y,412)
    ctx.fillText(line,256,y,412)
  }
  return ctx.canvas
}
