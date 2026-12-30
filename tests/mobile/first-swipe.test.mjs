// First contact with the page is one long slide. Three different claims, never to be mixed up:
//   S*  Chromium. "native" uses Chromium's own rule, "model" adds iosTapRule() from lib.mjs.
//   K*  webkit.test.mjs: a real WebKit engine on Linux.
//   Neither is an iPhone. The device checklist is in AUDIO-HANDOFF.md.
import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {serve,launch,coldPhone,iosTapRule,sleep,DIST} from './lib.mjs'
let site,browser
before(async()=>{site=await serve();browser=await launch()})
after(async()=>{await browser?.close();await site?.close()})
const SEEN=`({
  states:__qa.contexts.map(c=>c.state), clock:__qa.contexts.at(-1)?.currentTime??0,
  starts:__qa.starts.length, locked:__qa.starts.filter(s=>s.state!=='running').length,
  peak:Math.max(0,...__qa.peaks.map(x=>x[1])), cracked:localStorage.cracked,
  ask:document.querySelector('.actions .tap')?.textContent??null, sound:document.querySelector('.sound').getAttribute('aria-pressed')
})`
const clear=async p=>{await sleep(900);return p.read('(__qa.peaks.length=0,__qa.starts.length=0)')}
async function swipe(p,{during}={}){
  await p.down();await sleep(60)
  for(const dx of [30,70,20,-60,-20,60]){await p.slide(dx);await sleep(260)}
  const mid=during&&await p.read(SEEN)
  await p.up();await sleep(700)
  return mid
}
async function tap(p,sel){await p.tap(sel);await sleep(500)}

test('S1 native: where a slide may unlock sound, it does, and nobody is asked to tap',async t=>{
  const p=await coldPhone(browser,site.url)
  try{
    assert.equal((await p.read(SEEN)).ask,null)
    await swipe(p);const r=await p.read(SEEN);t.diagnostic(JSON.stringify(r))
    assert.equal(r.cracked,'1');assert.equal(r.ask,null);assert.equal(r.locked,0);assert.ok(r.clock>0&&r.peak>0)
  }finally{await p.context.close()}
})

test('S2 model: the first slide stays silent, says so, queues nothing; one tap then gives sound',async t=>{
  const p=await coldPhone(browser,site.url,{init:iosTapRule})
  try{
    const fresh=await p.read(SEEN)
    assert.ok(fresh.ask,'asks for a tap before the first touch');assert.equal(fresh.sound,'true','sound stays on by default')
    for(let i=1;i<=2;i++){
      await swipe(p);const r=await p.read(SEEN);t.diagnostic(`slide ${i}: `+JSON.stringify(r))
      assert.equal(r.cracked,'1');assert.equal(r.starts,0,'nothing is queued for a late burst');assert.equal(r.peak,0);assert.equal(r.clock,0);assert.ok(r.ask)
    }
    await sleep(1300) // let the remembered break expire
    await tap(p,'.actions button')
    const after=await p.read(SEEN);t.diagnostic('tap on reset: '+JSON.stringify(after))
    assert.equal(after.ask,null);assert.equal(after.locked,0);assert.ok(after.clock>0&&after.peak>0,'the tap is answered with sound')
    assert.ok(after.starts<=2,'one short answer, not a burst')
    await clear(p)
    const mid=await swipe(p,{during:true});t.diagnostic('next slide, finger still down: '+JSON.stringify(mid))
    assert.ok(mid.peak>0&&mid.starts>30,'crack and break sound while sliding');assert.equal(mid.locked,0)
  }finally{await p.context.close()}
})

test('S3 model: a first tap on the clock rings it once, then slides are heard',async t=>{
  const p=await coldPhone(browser,site.url,{init:iosTapRule})
  try{
    assert.equal((await p.read(SEEN)).ask,'轻点叫醒闹钟')
    await tap(p);await sleep(500)
    assert.equal(await p.read("document.querySelector('.actions p').textContent"),'捏碎它，再睡五分钟。')
    const r=await p.read(SEEN);t.diagnostic(JSON.stringify(r))
    assert.equal(r.starts,24,'eight bell strokes of three partials, once');assert.equal(r.cracked,'0');assert.equal(r.ask,null);assert.ok(r.peak>0)
    await clear(p);const mid=await swipe(p,{during:true})
    assert.ok(mid.peak>0);assert.equal(mid.locked,0)
  }finally{await p.context.close()}
})

test('S4 model: every toy sounds on its first slide once it was picked with a tap',async t=>{
  for(let n=1;n<=6;n++){
    const p=await coldPhone(browser,site.url,{init:iosTapRule})
    try{
      await tap(p,`nav button:nth-child(${n})`);await sleep(600);await clear(p)
      const mid=await swipe(p,{during:true});t.diagnostic(n+': '+JSON.stringify(mid))
      assert.ok(mid.peak>0&&mid.starts>0);assert.equal(mid.locked,0);assert.equal(mid.cracked,'1')
    }finally{await p.context.close()}
  }
})

test('S5 model: mute hides the request and stays silent, unmute is itself the tap',async()=>{
  const p=await coldPhone(browser,site.url,{init:iosTapRule})
  try{
    await tap(p,'.sound');let r=await p.read(SEEN)
    assert.equal(r.sound,'false');assert.equal(r.ask,null)
    await swipe(p);r=await p.read(SEEN);assert.equal(r.starts,0);assert.equal(r.ask,null)
    await tap(p,'.sound');r=await p.read(SEEN)
    assert.equal(r.sound,'true');assert.equal(r.ask,null);assert.ok(r.peak>0&&r.clock>0);assert.equal(r.starts,2,'one confirmation')
  }finally{await p.context.close()}
})

test('S6 the diagnosis panel is not in the production build',async()=>{
  for(const f of (await readdir(join(DIST,'assets'))).filter(f=>f.endsWith('.js')))
    assert.ok(!(await readFile(join(DIST,'assets',f),'utf8')).includes('audio-debug'),f)
})

test('S7 model: tapping outside right after a silent break cannot replay it',async t=>{
  const p=await coldPhone(browser,site.url,{init:iosTapRule})
  try{
    await p.down();await p.slide(80);await sleep(1200)
    await p.up()
    await tap(p,'header b')
    const r=await p.read(SEEN)
    t.diagnostic(JSON.stringify(r))
    assert.equal(r.cracked,'1')
    assert.equal(r.starts,2,'only the confirmation, no delayed break')
    assert.equal(r.ask,null)
  }finally{await p.context.close()}
})
