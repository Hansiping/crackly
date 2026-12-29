import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {serve,launch,phone,sleep,TOYS} from './lib.mjs'
let site,browser
before(async()=>{site=await serve();browser=await launch()})
after(async()=>{await browser?.close();await site?.close()})
const watch=()=>{
  window.__long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())__long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})
  window.__frame=[];const raf=window.requestAnimationFrame
  window.requestAnimationFrame=f=>raf.call(window,t=>{const a=performance.now();f(t);__frame.push(performance.now()-a)})
}
const vitals=async p=>{
  await p.cdp.send('HeapProfiler.collectGarbage');await sleep(150);await p.cdp.send('HeapProfiler.collectGarbage')
  const {metrics}=await p.cdp.send('Performance.getMetrics'),m=Object.fromEntries(metrics.map(x=>[x.name,x.value]))
  const g=await p.qa(()=>({gl:Object.fromEntries(Object.entries(__qa.gl).map(([k,v])=>[k,v.made-v.freed])),ctx:__qa.contexts.filter(c=>c.state!=='closed').length,canvas:document.querySelectorAll('canvas').length}))
  return {heapMB:+(m.JSHeapUsedSize/1048576).toFixed(1),nodes:m.Nodes,listeners:m.JSEventListeners,...g}
}

test('P1 20 rounds through all six toys, breaking one per round',async t=>{
  const p=await phone(browser,site.url);await p.cdp.send('Performance.enable')
  for(let i=0;i<6;i++){await p.toy(TOYS[i]).evaluate(b=>b.click());await sleep(150)}
  await sleep(3000);const log=[await vitals(p)]
  for(let r=1;r<=20;r++){
    for(let i=0;i<6;i++){await p.toy(TOYS[i]).evaluate(b=>b.click());await sleep(40)}
    await p.toy(TOYS[r%6]).evaluate(b=>b.click());await p.hold(1100)
    if(r%5===0){await sleep(2700);log.push(await vitals(p))}
  }
  log.forEach((v,i)=>t.diagnostic(`round ${i*5}: ${JSON.stringify(v)}`))
  const a=log[1],b=log.at(-1)
  assert.deepEqual(b.gl,a.gl,'GPU objects must level off');assert.equal(b.canvas,1);assert.ok(b.ctx<=1)
  assert.ok(b.heapMB-a.heapMB<6,`heap ${a.heapMB} -> ${b.heapMB}`);assert.ok(b.listeners-a.listeners<10)
  assert.deepEqual(p.errors,[]);await p.context.close()
})
test('P2 20 break and reset cycles',async t=>{
  const p=await phone(browser,site.url);await p.cdp.send('Performance.enable');await p.tapButton(p.toy('alarm'));await sleep(3500)
  await p.hold(1200);await p.tapButton(p.reset);await sleep(2700);const a=await vitals(p),n=await p.count()
  for(let i=0;i<20;i++){await p.hold(1100);await p.tapButton(p.reset)}
  await sleep(2700);const b=await vitals(p);t.diagnostic(JSON.stringify(a));t.diagnostic(JSON.stringify(b))
  assert.equal(await p.count(),n+20);assert.deepEqual(b.gl,a.gl);assert.ok(b.heapMB-a.heapMB<6);await p.context.close()
})
test('P3 start-up and first switch on a CPU slowed 4x',async t=>{
  // Relative numbers only: GPU work is done in software here and says nothing about a phone GPU.
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'})
  await context.addInitScript(watch);const page=await context.newPage(),cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  await page.goto(site.url);await page.waitForSelector('.stage canvas');await sleep(9000)
  const start=await page.evaluate(()=>__long.filter(l=>l[1]>120));t.diagnostic('start-up long tasks [at,ms] '+JSON.stringify(start))
  const cost={}
  for(const round of ['first','again'])for(const name of ['heart','limit','strawberry','chocolate','ice','alarm']){
    const ms=await page.evaluate(n=>{const b=document.querySelector(`nav button:has(img[src$="/${n}.webp"])`),t=performance.now();b.click();return Math.round(performance.now()-t)},name)
    cost[name+' '+round]=ms;await sleep(2500)
  }
  t.diagnostic('blocking ms per switch '+JSON.stringify(cost))
  const reset=[];for(let i=0;i<5;i++){await page.evaluate(()=>document.querySelector('nav button:has(img[src$="/alarm.webp"])').click());await sleep(300);reset.push(await page.evaluate(()=>{const t=performance.now();document.querySelector('.actions button').click();return Math.round(performance.now()-t)}));await sleep(300)}
  t.diagnostic('clock reset ms '+reset)
  await context.close();const worst=Math.max(...Object.values(cost));assert.ok(worst<400,`a tap blocks for ${worst} ms`)
})
