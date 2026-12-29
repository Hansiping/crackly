import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {serve,launch,phone,sleep} from './lib.mjs'
let site,browser
before(async()=>{site=await serve();browser=await launch()})
after(async()=>{await browser?.close();await site?.close()})

/** Emulated: headless Chromium cannot really be backgrounded. */
const background=(p,hidden)=>p.qa(new Function(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${hidden}});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'${hidden?'hidden':'visible'}'});document.dispatchEvent(new Event('visibilitychange'))`))

test('T1 25 quick taps: no break, no count, still responsive',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('strawberry'))
  for(let i=0;i<25;i++){await p.hold(45);await sleep(40)}
  assert.equal(await p.count(),0);assert.equal(await p.broken(),false)
  await p.hold(1400);assert.equal(await p.count(),1)
  for(let i=0;i<25;i++){await p.hold(60);await sleep(30)}
  assert.equal(await p.count(),1);assert.deepEqual(p.errors,[]);await p.context.close()
})
test('T2 finger slides off the toy and lifts outside: released, not stuck',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('chocolate'));await sleep(300)
  const a=await p.at();await p.down(a)
  for(let i=1;i<9;i++){await p.move([a[0]+i*20,a[1]+i*45]);await sleep(16)}
  await p.up();await sleep(60)
  // A slow machine may already have reached the break force while sliding; what matters is that lifting ends it.
  const lifted=await p.count(),sounds=await p.qa(()=>__qa.starts.length);await sleep(1500)
  assert.equal(await p.count(),lifted);assert.equal(await p.qa(()=>__qa.starts.length),sounds,'still squeezing after the finger left')
  await p.tapButton(p.reset);await p.hold(1400);assert.equal(await p.count(),lifted+1);await p.context.close()
})
test('T3 cancelled touch releases, next press works',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('heart'));await sleep(300)
  await p.down();await sleep(200);await p.cancel();await sleep(1200)
  assert.equal(await p.count(),0);await p.hold(1400);assert.equal(await p.count(),1);await p.context.close()
})
test('T4 a second finger neither doubles nor ends the squeeze',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('strawberry'));await sleep(300)
  const a=await p.at(.4,.5),b=await p.at(.65,.5)
  await p.down(a);await p.cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a[0],y:a[1],id:0},{x:b[0],y:b[1],id:1}]})
  await sleep(1400);await p.up();await sleep(100);assert.equal(await p.count(),1);await p.context.close()
})
test('T5 background during a press, then return (emulated)',async t=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('alarm'));await sleep(400)
  await p.down();await sleep(200);await background(p,true);await sleep(1300)
  const away=await p.qa(()=>({ctx:__qa.contexts.map(c=>c.state)}))
  assert.equal(await p.count(),0,'must not break in the background')
  await background(p,false);await p.up();await sleep(400)
  assert.ok(await p.ink()>.05,'canvas is drawn after returning')
  await p.hold(1400);assert.equal(await p.count(),1);assert.deepEqual(p.errors,[])
  t.diagnostic('audio context while hidden: '+away.ctx);await p.context.close()
})
test('T6 WebGL context lost in the background comes back',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('alarm'));await sleep(500)
  const before=await p.ink()
  await p.qa(()=>{window.__lose=document.querySelector('.stage canvas').getContext('webgl2').getExtension('WEBGL_lose_context');__lose.loseContext()})
  await sleep(300);await p.hold(200);await p.qa(()=>__lose.restoreContext());await sleep(1500)
  const later=await p.ink();assert.ok(Math.abs(later-before)<.12,`${before} -> ${later}`)
  await p.hold(1400);assert.equal(await p.count(),1);await p.context.close()
})
test('T7 rotating mid-press and back',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('strawberry'));await sleep(300)
  await p.down();await sleep(200);await p.page.setViewportSize({width:844,height:390});await sleep(400);await p.up();await sleep(300)
  const n=await p.count()
  const fit=await p.qa(()=>{const c=document.querySelector('.stage canvas'),r=c.getBoundingClientRect();return Math.abs(c.width/c.height-r.width/r.height)})
  assert.ok(fit<.02,'canvas follows its box')
  await p.page.setViewportSize({width:390,height:844});await sleep(300);await p.tapButton(p.reset)
  await p.hold(1400);assert.equal(await p.count(),n+1);assert.deepEqual(p.errors,[]);await p.context.close()
})
test('T8 focus mode: enter, break, reset, leave',async()=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('heart'));await p.tapButton(p.zoom);await sleep(300)
  assert.equal(await p.page.locator('nav').isVisible(),false)
  await p.hold(1400);assert.equal(await p.broken(),true)
  await p.tapButton(p.reset);assert.equal(await p.broken(),false);await p.tapButton(p.zoom)
  assert.equal(await p.page.locator('nav').isVisible(),true);assert.equal(await p.count(),1);await p.context.close()
})
test('T9 writing a worry and walking away keeps the toy that is on the table',async t=>{
  const p=await phone(browser,site.url);await p.tapButton(p.toy('heart'));await sleep(300)
  const before=await p.page.locator('h1').innerText()
  await p.input.fill('好烦');await p.input.blur();await sleep(300)
  const after=await p.page.locator('h1').innerText();t.diagnostic(`${before} -> ${after}`)
  await p.context.close();assert.equal(after,before)
})
// 664 px is roughly what Safari leaves on a 390x844 phone with its bars showing.
for(const [width,height,min] of [[320,568,200],[360,640,250],[360,740,250],[390,664,250],[390,844,300],[430,932,300],[768,1024,400],[844,390,200],[667,375,200]])
  test(`T10 layout ${width}x${height}`,async t=>{
    const p=await phone(browser,site.url,{width,height,wait:300})
    const m=()=>p.qa(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {sw:document.documentElement.scrollWidth-innerWidth,sh:document.documentElement.scrollHeight-innerHeight,stage:Math.round(r('.stage').width),reset:Math.round(innerHeight-r('.actions button').bottom),
      small:[...document.querySelectorAll('button')].map(b=>[b.textContent.trim(),b.getBoundingClientRect()]).filter(([,b])=>b.width&&(b.width<43.5||b.height<43.5)).map(([n,b])=>`${n} ${Math.round(b.width)}x${Math.round(b.height)}`)}})
    const a=await m();await p.tapButton(p.zoom);await sleep(200);const f=await m()
    t.diagnostic(`home ${JSON.stringify(a)} focus ${JSON.stringify(f)}`);await p.context.close()
    const bad=[]
    if(a.sw>0||f.sw>0)bad.push('horizontal scroll');if(a.stage<min)bad.push(`toy only ${a.stage}px`)
    if(a.reset<0)bad.push(`reset button ${-a.reset}px below the fold`);if(f.reset<0)bad.push(`focus: reset ${-f.reset}px below the fold`)
    if(a.small.length)bad.push('small targets '+a.small);assert.deepEqual(bad,[])
  })
