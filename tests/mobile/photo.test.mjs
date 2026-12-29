import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {serve,launch,phone,sleep} from './lib.mjs'
// The photo entry was retired in 20b1833. F1-F4 passed or failed as reported on 683992c and wait here for its return.
let site,browser,retired=false
before(async()=>{site=await serve();browser=await launch();const p=await phone(browser,site.url);retired=!await p.page.locator('input[type=file]').count();await p.context.close()})
after(async()=>{await browser?.close();await site?.close()})
/** A synthetic picture in a colour no toy uses. */
async function picture(p,w=600,h=800,type='image/png'){
  const b64=await p.page.evaluate(([w,h,type])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#7a00ff';x.fillRect(0,0,w,h);x.fillStyle='#00ff40';x.fillRect(w*.3,h*.4,w*.4,h*.2);return c.toDataURL(type).split(',')[1]},[w,h,type])
  return {name:'qa-synthetic.'+type.split('/')[1],mimeType:type,buffer:Buffer.from(b64,'base64')}
}
const seen=async p=>{
  const png=(await p.page.locator('.stage').screenshot()).toString('base64')
  return p.page.evaluate(async b=>{const i=new Image();i.src='data:image/png;base64,'+b;await i.decode();const c=document.createElement('canvas');c.width=c.height=100;const x=c.getContext('2d');x.drawImage(i,0,0,100,100);const d=x.getImageData(0,0,100,100).data;let n=0;for(let k=0;k<d.length;k+=4)if(d[k+2]>140&&d[k+1]<110&&d[k]<190&&d[k+2]-d[k]>40)n++;return n/1e4},png)
}
const file=p=>p.page.locator('input[type=file]')

test('F1 photo life cycle: apply, change toy, reset, limit card, remove',async t=>{
  if(retired)return t.skip('photo feature is retired')
  const p=await phone(browser,site.url);await p.tapButton(p.toy('strawberry'));await sleep(300)
  await file(p).setInputFiles(await picture(p));await sleep(600);const steps={applied:await seen(p)}
  await p.tapButton(p.toy('chocolate'));await sleep(500);steps.chocolate=await seen(p)
  await p.hold(1400);await p.tapButton(p.reset);await sleep(500);steps.afterReset=await seen(p)
  await p.tapButton(p.toy('limit'));await sleep(500);steps.limitCard=await seen(p)
  await p.tapButton(p.toy('strawberry'));await sleep(500);steps.backToStrawberry=await seen(p)
  await file(p).setInputFiles(await picture(p));await sleep(500);steps.again=await seen(p)
  await p.page.getByText('移除图案').tap();await sleep(500);steps.removed=await seen(p)
  t.diagnostic('photo-coloured share '+JSON.stringify(steps))
  for(const k of ['applied','chocolate','afterReset','again'])assert.ok(steps[k]>.03,k)
  for(const k of ['limitCard','backToStrawberry','removed'])assert.ok(steps[k]<.01,k)
  assert.deepEqual(p.errors,[]);await p.context.close()
})
test('F2 the photo never leaves the page or touches storage',async t=>{
  if(retired)return t.skip('photo feature is retired')
  const p=await phone(browser,site.url);await sleep(1500);const before=p.requests.length,served=site.requests.length
  await file(p).setInputFiles(await picture(p,3000,2000,'image/jpeg'));await sleep(800);await p.hold(1400);await p.tapButton(p.reset);await p.tapButton(p.toy('ice'));await sleep(1500)
  const later=p.requests.slice(before);t.diagnostic('requests after choosing a photo: '+JSON.stringify(later.map(r=>r.method+' '+r.url.slice(0,60))))
  // The favicon may be re-read from the worker cache; that is a plain GET of a shipped file.
  assert.ok(later.every(r=>r.method==='GET'&&!r.body&&(r.url.startsWith('blob:')||/\/(icon|toys\/|assets\/|manifest)[^?]*$/.test(r.url))));assert.ok(site.requests.slice(served).every(r=>r.startsWith('GET ')))
  assert.ok(p.requests.every(r=>r.url.startsWith(site.url)||/^(blob|data):/.test(r.url)),'no third-party host at all')
  const kept=await p.qa(async()=>({local:Object.keys(localStorage),session:Object.keys(sessionStorage),db:(await indexedDB.databases()).length,cached:(await Promise.all((await caches.keys()).map(async n=>(await (await caches.open(n)).keys()).map(r=>new URL(r.url).pathname)))).flat()}))
  t.diagnostic(JSON.stringify(kept));assert.deepEqual(kept.local,['cracked']);assert.deepEqual(kept.session,[]);assert.equal(kept.db,0);assert.ok(!kept.cached.some(x=>/blob|photo|qa-/.test(x)))
  await p.page.reload();await p.page.waitForSelector('.stage canvas');await p.tapButton(p.toy('strawberry'));await sleep(500);assert.ok(await seen(p)<.01,'gone after reload');await p.context.close()
})
test('F3 broken file, slow decode and 48 MP photo',async t=>{
  if(retired)return t.skip('photo feature is retired')
  const p=await phone(browser,site.url)
  await file(p).setInputFiles({name:'x.png',mimeType:'image/png',buffer:Buffer.from('not a picture')});await sleep(400)
  assert.match(await p.page.locator('[role=status]').innerText(),/JPG/)
  // Change toy while a large photo is still decoding: the late photo must not land on the new toy.
  const big=await picture(p,8000,6000,'image/jpeg');const t0=Date.now()
  await file(p).setInputFiles(big);await p.toy('alarm').evaluate(b=>b.click());await sleep(2500)
  assert.ok(await seen(p)<.01,'late photo ignored');await file(p).setInputFiles(big);await sleep(2500);assert.ok(await seen(p)>.03)
  t.diagnostic(`48 MP handled, ${Date.now()-t0} ms including waits`);assert.deepEqual(p.errors,[]);await p.context.close()
})
test('F4 choosing a photo keeps the current toy',async t=>{
  if(retired)return t.skip('photo feature is retired')
  const p=await phone(browser,site.url);await p.tapButton(p.toy('heart'));await sleep(300);const a=await p.page.locator('h1').innerText()
  await file(p).setInputFiles(await picture(p));await sleep(600);const b=await p.page.locator('h1').innerText();await p.context.close();assert.equal(b,a)
})
test('F5 a retired photo feature leaves nothing behind in either language',async t=>{
  if(!retired)return t.skip('photo feature is present')
  for(const locale of ['zh-CN','en-US']){
    const p=await phone(browser,site.url,{locale}),text=await p.page.locator('body').innerText()
    assert.ok(!/照片|裁剪|photo|crop/i.test(text),text);await p.context.close()
  }
})
