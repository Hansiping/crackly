import { cues, inCubic, prog, spring, W } from '../timeline'

/** Captions: one rounded face, one ink, springing in word by word. */
export function captions(ctx: CanvasRenderingContext2D, t: number) {
  ctx.textBaseline = 'middle'
  for (const c of cues.captions as { text: string; in: number; out: number; y: number; size: number; x?: number; pill?: boolean }[]) {
    if (t < c.in || t >= c.out + .16) continue
    ctx.save()
    ctx.font = `600 ${c.size}px Fredoka`; ctx.textAlign = 'left'
    const words = c.text.split(' '), space = ctx.measureText(' ').width, widths = words.map(w => ctx.measureText(w).width)
    const total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1), cx = c.x ?? W / 2, leave = inCubic(prog(t, c.out, c.out + .16))
    ctx.globalAlpha = 1 - leave; ctx.translate(0, -40 * leave)
    if (c.pill) {
      const s = spring(t - c.in, 2.6, .5), w = total + 104, h = c.size * 1.9
      ctx.translate(cx, c.y); ctx.scale(s, s); ctx.translate(-cx, -c.y)
      ctx.shadowColor = 'rgba(150,40,70,.28)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 14
      ctx.fillStyle = '#aa2650'; ctx.beginPath(); ctx.roundRect(cx - w / 2, c.y - h / 2, w, h, h / 2); ctx.fill()
      ctx.shadowColor = 'transparent'; ctx.fillStyle = '#fff'; ctx.fillText(c.text, cx - total / 2, c.y + 3)
    } else {
      let x = cx - total / 2
      ctx.fillStyle = '#4d1f33'
      words.forEach((word, i) => {
        const u = t - c.in - i * .067, s = spring(u, 2.9, .48)
        if (u > 0) {
          ctx.save(); ctx.globalAlpha *= Math.min(1, u * 12)
          ctx.translate(x + widths[i] / 2, c.y + (1 - s) * 70); ctx.scale(.7 + .3 * s, .7 + .3 * s)
          ctx.fillText(word, -widths[i] / 2, 0); ctx.restore()
        }
        x += widths[i] + space
      })
    }
    ctx.restore()
  }
  for (const n of cues.notes) if (t >= n.in && t < n.out + .16) {
    ctx.save(); ctx.globalAlpha = .92 * (1 - prog(t, n.out, n.out + .16)); ctx.font = '500 36px Fredoka'; ctx.textAlign = 'center'; ctx.fillStyle = '#7a4030'
    ctx.lineJoin = 'round'; ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(255,240,228,.72)'; ctx.strokeText(n.text, W / 2, n.y); ctx.fillText(n.text, W / 2, n.y); ctx.restore()
  }
}
/** The app's own ∞ reward (.reward in src/style.css): bold 75px Georgia on a 388px stage. */
export function infinity(ctx: CanvasRenderingContext2D, t: number, x: number, y: number, stage: number) {
  const c = cues.infinity
  if (t < c.in || t >= c.out) return
  const s = spring(t - c.in, 2.7, .4) * (1 - inCubic(prog(t, c.out - .12, c.out))), k = stage / 388
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s)
  ctx.font = `700 ${75 * k}px Gelasio`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.shadowColor = '#007749aa'; ctx.shadowBlur = 9 * k; ctx.shadowOffsetY = 3 * k; ctx.fillStyle = '#fff'
  ctx.fillText('∞', 0, 0); ctx.restore()
}
