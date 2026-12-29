import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {serve,launch,phone,sleep} from './lib.mjs'
// A real keyboard, its suggestion bar and IME candidates cannot be seen here. The keyboard is emulated by a shorter window.
let site,browser
before(async()=>{site=await serve();browser=await launch()})
after(async()=>{await browser?.close();await site?.close()})
const shown=l=>l.evaluate(e=>getComputedStyle(e).visibility!=='hidden')
const title=p=>p.page.locator('h1').innerText()

test('I1 editing hides the toy, leaving restores it, count is kept',async()=>{
  const p=await phone(browser,site.url);const stage=p.page.locator('article');await p.hold(1400);const n=await p.count();assert.equal(n,1);await p.tapButton(p.reset)
  await p.input.tap();await sleep(150);assert.equal(await shown(stage),false)
  // A press where the hidden toy sits must not squeeze it.
  const sounds=await p.qa(()=>__qa.starts.length);await p.hold(1200);await sleep(200);assert.equal(await p.count(),n);assert.equal(await p.qa(()=>__qa.starts.length),sounds)
  await p.input.blur();await sleep(200);assert.equal(await shown(stage),true);assert.ok(await p.ink()>.05)
  assert.equal(await p.count(),n);await p.hold(1400);assert.equal(await p.count(),n+1);await p.context.close()
})
test('I2 keywords pick the toy and print on it, other text goes on the chosen toy, x clears',async()=>{
  const p=await phone(browser,site.url),x=p.page.getByLabel('清除烦恼')
  for(const [text,want] of [['失恋了','水晶爱心'],['不想早起','再睡五分钟'],['老板 <b>😤','再睡五分钟']]){
    await p.input.fill(text);await p.input.press('Enter');await sleep(500);assert.equal(await title(p),want);assert.equal(await p.input.inputValue(),text)
    assert.equal(await p.page.evaluate(()=>document.activeElement?.tagName!=='INPUT'),true,'keyboard closes')
    await x.tap();await sleep(250);assert.equal(await p.input.inputValue(),'');assert.equal(await title(p),want)
  }
  await p.input.fill('额度用完');await p.input.press('Enter');await sleep(400);assert.equal(await title(p),'Codex 额度用完了');assert.deepEqual(p.errors,[]);await p.context.close()
})
test('I6 print survives toy change and reset, is gone after the break, even with an instant reset',async t=>{
  const p=await phone(browser,site.url),shot=()=>p.page.locator('.stage').screenshot()
  // White lettering: share of near-white pixels in the middle of a brown toy.
  const white=async()=>{const b=(await shot()).toString('base64');return p.page.evaluate(async b=>{const i=new Image();i.src='data:image/png;base64,'+b;await i.decode();const c=document.createElement('canvas');c.width=c.height=120;const x=c.getContext('2d');x.drawImage(i,0,0,120,120);const d=x.getImageData(35,45,50,50).data;let n=0;for(let k=0;k<d.length;k+=4)if(Math.min(d[k],d[k+1],d[k+2])>165)n++;return n/2500},b)}
  await p.tapButton(p.toy('chocolate'));await sleep(500);const plain=await white()
  await p.input.fill('加班好烦');await p.input.press('Enter');await sleep(600);const printed=await white()
  await p.tapButton(p.toy('strawberry'));await sleep(300);await p.tapButton(p.toy('chocolate'));await p.tapButton(p.reset);await sleep(600);const kept=await white()
  const n=await p.count();await p.hold(1100);await p.tapButton(p.reset);await sleep(900);const after=await white()
  t.diagnostic(JSON.stringify({plain,printed,kept,after}));assert.ok(printed>plain+.004);assert.ok(kept>plain+.004);assert.ok(after<plain+.002,'letters left behind')
  assert.equal(await p.count(),n+1);assert.equal(await p.input.inputValue(),'');await p.context.close()
})
test('I3 Chinese composition is not disturbed',async()=>{
  const p=await phone(browser,site.url);await p.input.tap()
  for(const text of ['s','sh','shi','shil'])await p.cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length})
  await p.cdp.send('Input.insertText',{text:'失恋'});await sleep(100);assert.equal(await p.input.inputValue(),'失恋')
  await p.input.press('Enter');await sleep(400);assert.equal(await title(p),'水晶爱心');await p.context.close()
})
test('I4 with a keyboard-sized window the field and hint stay visible',async t=>{
  for(const [width,height] of [[390,400],[360,330],[320,260]]){
    const p=await phone(browser,site.url,{width,height:height+300});await p.input.tap();await p.page.setViewportSize({width,height});await sleep(300)
    const r=await p.qa(()=>{const b=s=>document.querySelector(s).getBoundingClientRect();return {input:[b('form').top,b('form').bottom].map(Math.round),hint:Math.round(b('.hint p').bottom),scroll:scrollY,h:innerHeight}})
    t.diagnostic(`${width}x${height} ${JSON.stringify(r)}`);assert.ok(r.input[0]>=0&&r.input[1]<=r.h);assert.ok(r.hint<=r.h,`hint ends at ${r.hint} of ${r.h}`);await p.context.close()
  }
})
test('I5 the worry text is not stored or sent',async()=>{
  const p=await phone(browser,site.url);const n=site.requests.length;await p.input.fill('秘密烦恼');await p.input.press('Enter');await sleep(600)
  const kept=await p.qa(()=>JSON.stringify([{...localStorage},{...sessionStorage},location.href]));assert.ok(!kept.includes('秘密'));assert.ok(!p.requests.some(r=>r.body||/%E7%A7%98/i.test(r.url)));assert.equal(site.requests.length,n);await p.context.close()
})
test('I7 the clock dial is clean again after a printed one was crushed',async t=>{
  const p=await phone(browser,site.url)
  // The briefcase of a work worry is brown; the dial between the numerals has no brown.
  const brown=async()=>{const b=(await p.page.locator('.stage').screenshot()).toString('base64');return p.page.evaluate(async b=>{const i=new Image();i.src='data:image/png;base64,'+b;await i.decode();const c=document.createElement('canvas');c.width=c.height=200;const x=c.getContext('2d');x.drawImage(i,0,0,200,200);const d=x.getImageData(75,70,50,35).data;let n=0;for(let k=0;k<d.length;k+=4)if(d[k]>90&&d[k]<185&&d[k+1]<105&&d[k+2]<85&&d[k]-d[k+2]>45)n++;return n},b)}
  await p.tapButton(p.toy('alarm'));await sleep(500);const plain=await brown()
  await p.input.fill('加班好烦');await p.input.press('Enter');await sleep(600);const printed=await brown()
  await p.hold(1100);await p.tapButton(p.reset);await sleep(900);const after=await brown()
  t.diagnostic(JSON.stringify({plain,printed,after}));assert.ok(printed>plain+40);assert.ok(after<plain+12,'print left on the dial');await p.context.close()
})
