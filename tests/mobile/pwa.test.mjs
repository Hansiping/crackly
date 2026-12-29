import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {cp,mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve,launch,phone,sleep,DIST,ROOT} from './lib.mjs'
let browser;const temp=[]
before(async()=>{browser=await launch()})
after(async()=>{await browser?.close();for(const d of temp)await rm(d,{recursive:true,force:true})})
const ready=async page=>{for(let i=0;i<40;i++){if(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.active&&!!navigator.serviceWorker.controller))return true;await sleep(150)}return false}
const waiting=async(page,seconds=20)=>{for(let i=0;i<seconds*4;i++){if(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting))return true;await sleep(250)}return false}
/** A second release: same app, new title and new hashed script name, worker rebuilt by the real script. */
async function release(name){
  const dir=await mkdtemp(join(tmpdir(),'crackly-'));temp.push(dir)
  await cp(DIST,join(dir,'dist'),{recursive:true});await cp(join(ROOT,'scripts'),join(dir,'scripts'),{recursive:true})
  const js=(await readdir(join(dir,'dist/assets'))).find(f=>f.endsWith('.js')),html=join(dir,'dist/index.html')
  await writeFile(join(dir,'dist/assets/index-'+name+'.js'),await readFile(join(dir,'dist/assets',js)));await rm(join(dir,'dist/assets',js))
  await writeFile(html,(await readFile(html,'utf8')).replace(js,'index-'+name+'.js').replace(/<title>.*?<\/title>/,`<title>${name}</title>`))
  execFileSync(process.execPath,['scripts/offline.mjs'],{cwd:dir});return join(dir,'dist')
}
test('W1 works after the server is gone, including a photo when the feature is present',async t=>{
  const site=await serve(),p=await phone(browser,site.url);assert.ok(await ready(p.page));const url=site.url;await p.page.close();await site.close()
  for(const q of ['','?utm_source=x']){
    const page=await p.context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.goto(url+q);await page.waitForSelector('.stage canvas',{timeout:8000});await sleep(500)
    const broken=await page.evaluate(()=>[...document.images].filter(i=>!i.naturalWidth).length);assert.equal(broken,0);assert.deepEqual(errors,[]);if(q||!await page.locator('input[type=file]').count()){await page.close();continue}
    const b64=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=200;c.getContext('2d').fillRect(0,0,200,200);return c.toDataURL().split(',')[1]})
    await page.locator('input[type=file]').setInputFiles({name:'qa.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')})
    await page.getByText('移除图案').waitFor({timeout:4000});await page.close()
  }
  await p.context.close()
})
test('W2 installs on hosts that redirect /index.html to /',async()=>{
  const site=await serve(DIST,{cleanUrls:true}),p=await phone(browser,site.url);await sleep(2500)
  const ok=await ready(p.page);await p.context.close();await site.close();assert.ok(ok,'worker never activated: no offline mode at all')
})
test('W3 upgrade: old page keeps working, new one takes over after closing, old cache removed',async t=>{
  const site=await serve(await release('v1')),p=await phone(browser,site.url);assert.ok(await ready(p.page));assert.equal(await p.page.title(),'v1')
  site.root=await release('v2')
  await p.page.reload();await p.page.waitForSelector('.stage canvas');const t0=Date.now()
  const alone=await waiting(p.page,20);t.diagnostic(alone?`update found by itself after ${Date.now()-t0} ms`:'update NOT found by itself within 20 s of a reload')
  if(!alone){await p.page.evaluate(async()=>(await navigator.serviceWorker.getRegistration()).update());assert.ok(await waiting(p.page,20))}
  const state=await p.page.evaluate(async()=>({title:document.title,waiting:!!(await navigator.serviceWorker.getRegistration()).waiting,caches:(await caches.keys()).length}))
  t.diagnostic('after reload '+JSON.stringify(state));await p.page.reload();await sleep(1200);t.diagnostic('after a second reload: '+await p.page.title())
  await p.page.close();await sleep(800);const page=await p.context.newPage();await page.goto(site.url);await page.waitForSelector('.stage canvas');await sleep(800)
  const end=await page.evaluate(async()=>({title:document.title,caches:(await caches.keys()).length}));t.diagnostic('after closing every tab '+JSON.stringify(end))
  await p.context.close();await site.close();assert.deepEqual(state,{title:'v1',waiting:true,caches:2});assert.deepEqual(end,{title:'v2',caches:1})
})
test('W4 an open app notices a new version and offers it',async()=>{
  const site=await serve(await release('v1')),p=await phone(browser,site.url);assert.ok(await ready(p.page));const before=await p.page.locator('body').innerText()
  site.root=await release('v2');await p.page.reload();await p.page.waitForSelector('.stage canvas');await waiting(p.page);await sleep(500)
  const after=await p.page.locator('body').innerText();await p.context.close();await site.close();assert.notEqual(after,before,'a new version was published, nothing on screen says so')
})
test('W5 a failed file during an update leaves the installed version usable offline',async()=>{
  const site=await serve(await release('v1')),p=await phone(browser,site.url);assert.ok(await ready(p.page))
  site.root=await release('bad');await rm(join(site.root,'toys/ice.webp'));await p.page.reload();await sleep(1500)
  await p.page.evaluate(async()=>(await navigator.serviceWorker.getRegistration()).update().catch(()=>{}));await sleep(3000)
  assert.ok(site.requests.some(r=>r.includes('index-bad')),'the update was attempted');const url=site.url;await p.page.close();await site.close()
  const page=await p.context.newPage();await page.goto(url);await page.waitForSelector('.stage canvas',{timeout:8000});assert.equal(await page.title(),'v1');await p.context.close()
})
test('W6 manifest and icons',async()=>{
  const m=JSON.parse(await readFile(join(DIST,'manifest.webmanifest'),'utf8')),size=async f=>{const b=await readFile(join(DIST,f));return b.readUInt32BE(16)+'x'+b.readUInt32BE(20)}
  for(const i of m.icons)assert.equal(await size(i.src),i.sizes);assert.equal(await size('/icon-180.png'),'180x180');assert.equal(m.display,'standalone')
})
