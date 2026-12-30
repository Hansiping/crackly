// Shared helpers. No project dependency is added: playwright-core is looked up in
// PLAYWRIGHT_CORE, then normal resolution, then the global npm folder.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {execSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {extname,join,resolve} from 'node:path'

export const ROOT=resolve(import.meta.dirname,'../..')
export const DIST=process.env.DIST??join(ROOT,'dist')
const require=createRequire(import.meta.url)
function findPlaywright(){
  const global=()=>execSync('npm root -g').toString().trim()
  for(const get of [()=>process.env.PLAYWRIGHT_CORE,()=>'playwright-core',()=>'playwright',
    ()=>global()+'/playwright-core',()=>global()+'/playwright',()=>global()+'/@playwright/mcp/node_modules/playwright-core']){
    const path=get()
    if(path)try{return require(path)}catch{}
  }
  throw Error('Set PLAYWRIGHT_CORE to a playwright-core folder')
}
const {chromium}=findPlaywright()
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'}

/** Static host. `cleanUrls` answers /index.html with a redirect to / like several CDNs do. */
export async function serve(root=DIST,{cleanUrls=false,port=0}={}){
  const state={root,requests:[]}
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://x').pathname
    state.requests.push(req.method+' '+path)
    if(cleanUrls&&path==='/index.html'){res.writeHead(308,{location:'/'});return res.end()}
    try{
      const file=join(state.root,path==='/'?'index.html':path)
      const body=await readFile(file)
      res.writeHead(200,{'content-type':TYPES[extname(file)]??'application/octet-stream','cache-control':'no-cache'});res.end(body)
    }catch{res.writeHead(404,{'content-type':'text/plain'});res.end('not found')}
  })
  await new Promise(done=>server.listen(port,'127.0.0.1',done))
  return Object.assign(state,{url:`http://127.0.0.1:${server.address().port}/`,port:server.address().port,
    close:()=>new Promise(done=>{server.closeAllConnections();server.close(done)})})
}

export function launch(args=[]){
  const local='/opt/pw-browsers/chromium'
  return chromium.launch({
    executablePath:process.env.CHROMIUM??(existsSync(local)?local:undefined),
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info','--js-flags=--expose-gc',...args]
  })
}

/** Runs in the page before any app code. Records what the app asks of Web Audio and WebGL. */
function probe(){
  const log={contexts:[],starts:[],cuts:[],peaks:[],gl:{},vibrate:0}
  window.__qa=log
  const Real=window.AudioContext
  window.AudioContext=class extends Real{
    constructor(...a){super(...a);log.contexts.push(this);this.__born=performance.now()
      this.addEventListener('statechange',()=>(this.__states??=[]).push([Math.round(performance.now()),this.state]))}
  }
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(to,...rest){
    if(to instanceof AudioDestinationNode&&!(this instanceof AnalyserNode)&&this.context instanceof Real){
      // A window of 0.7 s: a short one misses sounds whenever rendering holds up the timer.
      const meter=this.context.createAnalyser();meter.fftSize=32768;connect.call(this,meter)
      const data=new Float32Array(32768),ctx=this.context
      const timer=setInterval(()=>{
        if(ctx.state==='closed')return clearInterval(timer)
        meter.getFloatTimeDomainData(data);let p=0;for(const v of data)p=Math.max(p,Math.abs(v))
        log.peaks.push([Math.round(performance.now()),+p.toFixed(4)])
      },30)
    }
    return connect.call(this,to,...rest)
  }
  const disconnect=AudioNode.prototype.disconnect
  AudioNode.prototype.disconnect=function(...a){
    if(this instanceof GainNode)log.cuts.push(Math.round(performance.now()))
    return disconnect.apply(this,a)
  }
  for(const C of [OscillatorNode,AudioBufferSourceNode]){
    const start=C.prototype.start
    C.prototype.start=function(when=0,...r){
      log.starts.push({at:Math.round(performance.now()),kind:C===OscillatorNode?'osc':'noise',state:this.context.state,when:+when.toFixed(3),now:+this.context.currentTime.toFixed(3)})
      return start.call(this,when,...r)
    }
  }
  const gl=WebGL2RenderingContext.prototype
  for(const kind of ['Buffer','Texture','Framebuffer','Renderbuffer','Program','Shader','VertexArray']){
    const n=log.gl[kind]={made:0,freed:0}
    for(const [verb,key] of [['create','made'],['delete','freed']]){
      const real=gl[verb+kind];gl[verb+kind]=function(o){if(verb==='create'||o)n[key]++;return real.call(this,o)}
    }
  }
  const buzz=navigator.vibrate
  if(buzz)navigator.vibrate=function(...a){log.vibrate++;return buzz.apply(navigator,a)}
}

export const sleep=ms=>new Promise(done=>setTimeout(done,ms))

/** A touch phone: Chromium with emulated size, touch and user agent. It is not Safari and not an iPhone. */
export async function phone(browser,url,{width=390,height=844,locale='zh-CN',context:opts={},init,wait=700}={}){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale,...opts})
  await context.addInitScript(probe)
  if(init)await context.addInitScript(init)
  const page=await context.newPage(),errors=[],requests=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('request',r=>requests.push({method:r.method(),url:r.url(),body:r.postData()?.length??0}))
  await page.goto(url)
  await page.waitForSelector('.stage canvas, .fruit')
  await sleep(wait)
  const cdp=await context.newCDPSession(page)
  const send=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y,id=0])=>({x,y,id}))})
  const at=async(fx=.48,fy=.5)=>{const b=await page.locator('.stage').boundingBox();return [b.x+b.width*fx,b.y+b.height*fy]}
  const self={
    context,page,cdp,errors,requests,at,
    down:async(p,...more)=>send('touchStart',[p??await at(),...more]),
    move:async(...p)=>send('touchMove',p),
    up:()=>send('touchEnd',[]),
    cancel:()=>send('touchCancel',[]),
    async hold(ms,p){await self.down(p);await sleep(ms);await self.up()},
    tapButton:async locator=>{await locator.tap();await sleep(30)},
    /** By name, because the order on the home page changes. */
    toy:name=>page.locator(`nav button:has(img[src$="/${name}.webp"])`),
    input:page.locator('form input:not([type=file])'),
    reset:page.locator('.actions button'),
    sound:page.locator('header button').nth(1),
    zoom:page.locator('header .zoom'),
    count:()=>page.evaluate(()=>parseInt(document.querySelector('small').textContent)),
    broken:()=>page.evaluate(()=>/碎啦|∞|再睡|好起来|Gone|crushed|okay|Five more/.test(document.querySelector('.actions p').textContent)),
    qa:fn=>page.evaluate(fn),
    /** Fraction of stage pixels that are not background: catches blank or stuck canvases. */
    async ink(){
      const png=await page.locator('.stage').screenshot()
      return page.evaluate(async b64=>{
        const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode()
        const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.drawImage(img,0,0,64,64)
        const d=x.getImageData(0,0,64,64).data,o=[d[0],d[1],d[2]];let n=0
        for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-o[0])+Math.abs(d[i+1]-o[1])+Math.abs(d[i+2]-o[2])>60)n++
        return n/4096
      },png.toString('base64'))
    }
  }
  return self
}
/**
 * A page nobody has touched yet. Playwright's evaluate() and locators run with userGesture:true,
 * which silently unlocks audio and hides first-touch bugs, so this path uses raw CDP only.
 */
export async function coldPhone(browser,url,{width=390,height=844,init}={}){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale:'zh-CN'})
  await context.addInitScript(probe)
  if(init)await context.addInitScript(init)
  const page=await context.newPage(),cdp=await context.newCDPSession(page)
  await page.goto(url)
  await sleep(3500)
  const read=async expression=>{
    const r=await cdp.send('Runtime.evaluate',{expression:`JSON.stringify(${expression})`,userGesture:false,returnByValue:true})
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description)
    return JSON.parse(r.result.value??'null')
  }
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const box=sel=>read(`(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect())`)
  return {context,read,
    // Send the lift on schedule even if software rendering delays the start ACK.
    async tap(sel='.stage'){
      const point=await box(sel)
      const start=send('touchStart',[{...point,id:0}])
      await sleep(60)
      await Promise.all([start,send('touchEnd',[])])
    },
    down:async(sel='.stage')=>send('touchStart',[{...await box(sel),id:0}]),
    page,box,
    slide:async dx=>{const point=await box('.stage');await send('touchMove',[{...point,x:point.x+dx,id:0}])},
    up:()=>send('touchEnd',[])}
}
/**
 * MODEL of the iPhone rule, not Safari itself. Page script for coldPhone({init: iosTapRule}).
 * Sound is granted only while a finished tap is handled: one finger, at most 45 px and 0.75 s
 * (singleTapMovementThreshold and singleTapTimeThreshold in WebKit's WKTouchEventsGestureRecognizer.mm).
 * That a slide grants nothing is WebKit bug 212117. Chromium alone unlocks on any touchend and hides the problem.
 */
export function iosTapRule(){
  let x=0,y=0,at=0,tap=false,until=0
  const active=()=>performance.now()<until
  const measure=e=>{const t=e.touches[0]??e.changedTouches[0];tap&&=e.touches.length<2&&Math.abs(t.clientX-x)<=45&&Math.abs(t.clientY-y)<=45&&e.timeStamp-at<=750}
  addEventListener('touchstart',e=>{if(!e.isTrusted)return;const t=e.touches[0];tap=e.touches.length===1;x=t.clientX;y=t.clientY;at=e.timeStamp},{capture:true,passive:true})
  addEventListener('touchmove',measure,{capture:true,passive:true})
  addEventListener('touchend',e=>{measure(e);if(tap&&e.isTrusted)until=performance.now()+1000;tap=false},{capture:true,passive:true})
  let been=false
  Object.defineProperty(navigator,'userActivation',{configurable:true,get:()=>({get isActive(){return active()},get hasBeenActive(){return been||=until>0}})})
  const Real=window.AudioContext
  window.AudioContext=class extends Real{
    #granted=active()
    constructor(...a){super(...a);if(!this.#granted)void super.suspend()}
    resume(){
      this.#granted||=active()
      return this.#granted?super.resume():new Promise(()=>{}) // WebKit keeps the promise pending, it does not reject
    }
  }
  const supports=CSS.supports.bind(CSS)
  CSS.supports=(...a)=>a[0]==='-webkit-touch-callout'||supports(...a)
}
export const TOYS=['limit','alarm','heart','strawberry','chocolate','ice']
