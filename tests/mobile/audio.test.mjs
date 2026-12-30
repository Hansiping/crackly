import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {transform} from 'esbuild' // ships with vite
import {serve,launch,phone,coldPhone,sleep,ROOT,TOYS} from './lib.mjs'
let site,browser
before(async()=>{site=await serve();browser=await launch()})
after(async()=>{await browser?.close();await site?.close()})

test('A1 first long press: nothing piles up while audio is still locked',async t=>{
  const p=await coldPhone(browser,site.url)
  await p.down();await sleep(1500)
  const held=await p.read('({unlocked:navigator.userActivation.hasBeenActive,state:__qa.contexts[0]?.state,queued:__qa.starts.filter(s=>s.state!=="running").length})')
  await p.up();await sleep(700)
  const audible=await p.read('__qa.peaks.some(x=>x[1]>0)')
  assert.equal(audible,true,'first gesture gives audio without a sound button tap')
  t.diagnostic(`while holding: context ${held.state}, ${held.queued} sounds queued for one burst on release`)
  await p.context.close()
  assert.equal(held.unlocked,false,'test must not unlock audio by itself')
  assert.equal(held.queued,0)
})

test('A2 a tap on any button unlocks audio before the first squeeze',async t=>{
  const p=await coldPhone(browser,site.url)
  await p.down('nav button:nth-child(3)');await p.up();await sleep(500)
  const n=await p.read('__qa.contexts.length')
  await p.context.close()
  t.diagnostic(`contexts after tapping a toy button: ${n}`)
  assert.ok(n>0,'the button tap was a free chance to unlock, but was not used')
})

test('A3 six toys: every phase sounds, nothing throws',async t=>{
  for(let i=0;i<6;i++){
    const p=await phone(browser,site.url)
    await p.tapButton(p.toy(TOYS[i]));await sleep(400)
    await p.hold(120);await sleep(250)
    const tap=await p.qa(()=>__qa.starts.length)
    await p.hold(1400);await sleep(300)
    const full=await p.qa(()=>__qa.starts.length)
    await p.hold(150);await sleep(300)
    const knead=await p.qa(()=>__qa.starts.length)
    const peak=await p.qa(()=>Math.max(...__qa.peaks.map(x=>x[1])))
    t.diagnostic(`${TOYS[i]}: tap ${tap}, break ${full-tap}, knead ${knead-full} sources, live peak ${peak}`)
    assert.ok(tap>0&&full>tap&&knead>full);assert.equal(await p.count(),1);assert.deepEqual(p.errors,[])
    await p.context.close()
  }
})

test('A4 muting mid-ring is silent at once and stays silent',async()=>{
  const p=await phone(browser,site.url)
  await p.tapButton(p.toy('alarm'));await sleep(400)
  await p.down();await sleep(200)
  const box=await p.sound.boundingBox(),stage=await p.at()
  // Second finger on the mute button while the first still holds the clock.
  await p.cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stage[0],y:stage[1],id:0},{x:box.x+20,y:box.y+20,id:1}]})
  await p.cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{x:stage[0],y:stage[1],id:0}]})
  await sleep(80)
  if(await p.sound.getAttribute('aria-pressed')==='true')await p.sound.evaluate(b=>b.click())
  await sleep(50)
  const mark=await p.qa(()=>({n:__qa.starts.length,t:performance.now()}))
  await sleep(1400);await p.up();await sleep(300)
  const state=await p.qa(()=>({c:__qa.contexts.map(c=>c.state),n:__qa.starts.length}))
  assert.deepEqual(state.c,['closed']);assert.equal(state.n,mark.n);assert.equal(await p.broken(),true)
  await p.context.close()
})

test('A5 broken while muted, then unmuted: the next squeeze uses the soft filling voice',async()=>{
  const p=await phone(browser,site.url)
  await p.tapButton(p.toy('ice'));await p.tapButton(p.sound);await sleep(300)
  await p.hold(1400);assert.equal(await p.qa(()=>__qa.starts.length),0)
  await p.tapButton(p.sound);await sleep(100)
  await p.down();await sleep(120)
  const osc=await p.qa(()=>__qa.starts.filter(s=>s.kind==='osc').length)
  await p.up();await p.context.close()
  assert.equal(osc,2,'ice filling = 1 tone + 1 wobble; intact shell would be 3 partials')
})

test('A6 toggling sound quickly never leaves two contexts alive',async()=>{
  const p=await phone(browser,site.url)
  for(let i=0;i<12;i++){await p.sound.tap();if(i%2)await p.hold(60)}
  await sleep(300)
  const c=await p.qa(()=>__qa.contexts.map(c=>c.state))
  assert.ok(c.filter(s=>s!=='closed').length<=1,c.join());assert.deepEqual(p.errors,[])
  await p.context.close()
})

test('A7 clock ring is cut when the shell cracks, on release, reset and toy change',async t=>{
  for(const how of ['crack','release','reset','change']){
    const p=await phone(browser,site.url)
    await p.tapButton(p.toy('alarm'));await sleep(500)
    await p.down();await sleep(how==='crack'?900:180)
    const began=await p.qa(()=>__qa.starts[0].at)
    if(how==='release')await p.up()
    if(how==='reset')await p.reset.evaluate(b=>b.click())
    if(how==='change')await p.toy('strawberry').evaluate(b=>b.click())
    await sleep(120)
    const cut=await p.qa(()=>__qa.cuts[0])
    t.diagnostic(`${how}: ring cut ${cut-began} ms after touch`)
    assert.ok(cut&&cut-began<900,how)
    if(how!=='release')await p.up()
    await p.context.close()
  }
})

// ---- the synth itself, rendered offline so numbers do not depend on machine load ----
async function studio(){
  const {code}=await transform(await readFile(join(ROOT,'src/toy/sound.ts'),'utf8'),{loader:'ts',format:'esm'})
  const page=await browser.newPage();await page.goto(site.url+'manifest.webmanifest')
  await page.evaluate(async code=>{
    const {createToySounds}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})))
    /** plan: [seconds, 'event' | ['reset', flavor, worry]] */
    window.render=async(flavor,worry,plan,length=2)=>{
      const ctx=new OfflineAudioContext(1,44100*length,44100),s=createToySounds(flavor);s.reset(flavor,worry)
      for(const [at,e] of plan){
        const go=()=>Array.isArray(e)?s.reset(e[1],e[2]):s.play(ctx,e)
        if(at<=0)go();else ctx.suspend(at).then(()=>{go();ctx.resume()})
      }
      return (await ctx.startRendering()).getChannelData(0)
    }
    window.peak=d=>d.reduce((m,v)=>Math.max(m,Math.abs(v)),0)
    /** Share of energy in the strongest ~40 Hz wide line. Noise is low, a beep is high. */
    window.tonality=(d,from,n=4096)=>{
      const x=d.slice(from,from+n),p=[];for(let k=8;k<700;k++){let r=0,i=0;for(let j=0;j<x.length;j++){const w=.5-.5*Math.cos(6.28319*j/n),a=6.28319*k*j/n;r+=x[j]*w*Math.cos(a);i+=x[j]*w*Math.sin(a)}p.push(r*r+i*i)}
      const sum=p.reduce((a,b)=>a+b,0);let best=0;for(let k=2;k<p.length-2;k++)best=Math.max(best,p[k-2]+p[k-1]+p[k]+p[k+1]+p[k+2]);return best/sum
    }
  },code)
  return page
}
const SOUND={limit:['strawberry','limit'],alarm:['strawberry','alarm'],heart:['ice','heart'],strawberry:['strawberry'],chocolate:['chocolate'],ice:['ice']}

test('A8 chocolate opens with a dry snap, not a beep',async t=>{
  const page=await studio()
  const r=await page.evaluate(async()=>{
    const o={}
    for(const e of ['press','crack','break','release'])o[e]=+Math.max(tonality(await render('chocolate',undefined,[[0,e]],1),0)).toFixed(2)
    o.beepForReference=+tonality(await render('strawberry','alarm',[[0,'press']],1),0).toFixed(2)
    return o
  })
  t.diagnostic(JSON.stringify(r));await page.close()
  for(const e of ['press','crack','break','release'])assert.ok(r[e]<.25,e+' '+r[e])
})

test('A9 fast play stays below digital clipping',async t=>{
  const page=await studio(),bad=[]
  for(const [name,[flavor,worry]] of Object.entries(SOUND)){
    const r=await page.evaluate(async([flavor,worry])=>{
      const worst=async plan=>{let m=0;for(let i=0;i<6;i++)m=Math.max(m,peak(await render(flavor,worry,plan,3)));return +m.toFixed(2)}
      const taps=[],knead=[[0,'break']],cycle=[]
      for(let i=0;i<16;i++)taps.push([i*.11,'press'],[i*.11+.05,'release'])
      for(let i=0;i<14;i++)knead.push([.5+i*.11,'press'],[.5+i*.11+.05,'release'])
      for(let i=0;i<3;i++)cycle.push([i*.9,['reset',flavor,worry]],[i*.9+.01,'press'],[i*.9+.41,'crack'],[i*.9+.77,'break'])
      const one=[[0,'press'],[.405,'crack'],[.765,'break']]
      let over=0;for(let i=0;i<20;i++){const d=await render(flavor,worry,one,2);over+=d.filter(v=>Math.abs(v)>1).length/44.1/20}
      return {single:await worst(one),msOver1PerBreak:+over.toFixed(2),taps:await worst(taps),knead:await worst(knead),cycle:await worst(cycle),pileup:await worst([[0,'press'],[0,'crack'],[0,'break'],[.004,'release']])}
    },[flavor,worry])
    t.diagnostic(name+' '+JSON.stringify(r))
    for(const k of ['single','taps','knead','cycle'])if(r[k]>1)bad.push(name+'.'+k+'='+r[k])
  }
  await page.close();assert.deepEqual(bad,[])
})

test('A10 cutting the ring does not click',async t=>{
  const page=await studio()
  const jump=await page.evaluate(async()=>{
    // Reset cuts the ring with no sound to mask it.
    let worst=0,normal=0
    for(const at of [.05,.1,.13,.18,.22,.3]){const d=await render('strawberry','alarm',[[0,'press'],[at,['reset','strawberry','alarm']]],.6)
      const c=Math.round(at*44100);for(let i=1;i<d.length;i++){const s=Math.abs(d[i]-d[i-1]);if(Math.abs(i-c)<400)worst=Math.max(worst,Math.abs(d[i]-d[i-1])&&d[i]===0?s:0);else normal=Math.max(normal,s)}}
    return {worst:+worst.toFixed(3),normal:+normal.toFixed(3)}
  })
  await page.close();t.diagnostic(`largest step to zero at the cut ${jump.worst}, largest natural step ${jump.normal}`)
  assert.ok(jump.worst<=jump.normal)
})

test('A11 sound button reflects activation, mute, interruption and recovery',async t=>{
  const p=await phone(browser,site.url)
  try{
    const pressed=()=>p.sound.getAttribute('aria-pressed')
    const peak=()=>p.qa(()=>Math.max(0,...__qa.peaks.map(x=>x[1])))
    assert.equal(await pressed(),'true')
    await p.tapButton(p.sound)
    assert.equal(await pressed(),'false')
    await p.hold(150)
    assert.equal(await peak(),0)
    await p.tapButton(p.sound)
    await sleep(700)
    assert.equal(await pressed(),'true')
    assert.ok(await peak()>0)
    await sleep(900) // let the confirmation leave the meter window
    await p.qa(()=>__qa.contexts.at(-1).suspend())
    await sleep(500)
    assert.equal(await pressed(),'true')
    await p.qa(()=>{__qa.peaks.length=0})
    await p.hold(1400)
    await sleep(500)
    const toy=await peak()
    t.diagnostic(JSON.stringify({toy}))
    assert.ok(toy>0)
    assert.deepEqual(p.errors,[])
  }finally{await p.context.close()}
})

test('A12 first gesture slides across alarm and plays the actual break once',async t=>{
  const p=await coldPhone(browser,site.url)
  try{
    await p.down()
    await p.slide(68)
    await sleep(950)
    await p.slide(-55)
    await sleep(600)
    await p.up()
    await sleep(1200)
    const result=await p.read(`({
      count:localStorage.cracked,
      locked:__qa.starts.filter(s=>s.state!=='running').length,
      fragments:__qa.starts.filter(s=>s.kind==='noise').length,
      peak:Math.max(0,...__qa.peaks.map(x=>x[1]))
    })`)
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.count,'1')
    assert.equal(result.locked,0)
    // Alarm break has 36 fragments plus filling. A release alone has one.
    assert.ok(result.fragments>=36 && result.fragments<60)
    assert.ok(result.peak>0)
  }finally{await p.context.close()}
})
