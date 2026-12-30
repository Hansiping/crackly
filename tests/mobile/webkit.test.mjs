// Real WebKit (WebKitGTK MiniBrowser through WebKitWebDriver), Linux only. Skipped when it is not installed:
//   apt-get install webkit2gtk-driver xvfb dbus
// It proves how WebKit's own AudioContext treats this app with and without activation. It cannot prove the iPhone rule:
// this port has no touch classifier, and its driver delivers touches as a mouse. Untrusted pointer events stand in for a
// slide that grants nothing, so it is WebKit itself, not a stub, that withholds the sound.
import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {spawn,execSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {serve,sleep} from './lib.mjs'
const has=c=>{try{execSync('command -v '+c,{stdio:'ignore'});return true}catch{return false}}
const arch=process.arch==='arm64'?'aarch64':'x86_64'
const mini=process.env.MINIBROWSER??`/usr/lib/${arch}-linux-gnu/webkit2gtk-4.1/MiniBrowser`
const skip=!(has('WebKitWebDriver')&&has('Xvfb')&&has('dbus-run-session')&&existsSync(mini))&&'WebKitGTK is not installed'
const PORT=4571,children=[];let site,S
const call=async(method,path,body)=>{
  const r=await fetch(`http://127.0.0.1:${PORT}${path}`,{method,body:body&&JSON.stringify(body)}),{value}=await r.json()
  if(value?.error)throw Error(value.error+': '+value.message)
  return value
}
const js=(script,...args)=>call('POST',S+'/execute/sync',{script,args})
before(async()=>{
  if(skip)return
  site=await serve()
  const group={stdio:'ignore',detached:true}
  children.push(spawn('Xvfb',[':78','-screen','0','900x1000x24'],group));await sleep(1000)
  children.push(spawn('dbus-run-session',['--','WebKitWebDriver','--port='+PORT],{...group,env:{...process.env,DISPLAY:':78',LIBGL_ALWAYS_SOFTWARE:'1',WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS:'1'}}));await sleep(1500)
  const s=await call('POST','/session',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary:mini,args:['--automation']}}}})
  S='/session/'+s.sessionId;console.log('# engine: WebKitGTK '+s.capabilities.browserVersion)
})
after(async()=>{
  if(S)await call('DELETE',S).catch(()=>{})
  for(const c of children.reverse())try{process.kill(-c.pid)}catch{}
  await site?.close()
})

test('K1 WebKit: a slide without activation is silent and queues nothing; a real click gives real output',{skip,timeout:120000},async t=>{
  await call('POST',S+'/url',{url:site.url});await sleep(3500)
  await js(`window.Q={ctx:[],starts:0,early:0,peak:0};
    const connect=AudioNode.prototype.connect,Real=window.AudioContext;
    window.AudioContext=class extends Real{constructor(...a){super(...a);Q.ctx.push(this)}};
    AudioNode.prototype.connect=function(to,...r){
      if(to instanceof AudioDestinationNode&&!(this instanceof AnalyserNode)){
        const m=this.context.createAnalyser(),d=new Float32Array(2048);connect.call(this,m);
        setInterval(()=>{m.getFloatTimeDomainData(d);for(const v of d)Q.peak=Math.max(Q.peak,Math.abs(v))},20)}
      return connect.call(this,to,...r)};
    for(const C of [OscillatorNode,AudioBufferSourceNode]){const s=C.prototype.start;C.prototype.start=function(...a){Q.starts++;if(this.context.state!=='running')Q.early++;return s.apply(this,a)}}`)
  const read=()=>js(`return {ctx:Q.ctx.map(c=>[c.state,c.currentTime]),starts:Q.starts,early:Q.early,peak:Q.peak,cracked:localStorage.cracked,ask:document.querySelector('.actions .tap')?.textContent??null,been:navigator.userActivation.hasBeenActive,canvas:!!document.querySelector('.stage canvas')}`)
  const slide=()=>call('POST',S+'/execute/async',{args:[],script:`const done=arguments[0],el=document.querySelector('.stage'),r=el.getBoundingClientRect();
    el.setPointerCapture=()=>{}; // a synthetic pointer cannot be captured
    const send=(type,dx)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,pointerType:'touch',button:0,clientX:r.x+r.width/2+dx,clientY:r.y+r.height/2}));
    send('pointerdown',0);let i=0;const id=setInterval(()=>{send('pointermove',Math.sin(i++/4)*60);if(i>90){clearInterval(id);send('pointerup',0);window.dispatchEvent(new Event('touchend'));setTimeout(done,700)}},20)`})
  await slide();const silent=await read();t.diagnostic('slide: '+JSON.stringify(silent))
  assert.equal(silent.been,false,'the driver must not activate the page');assert.equal(silent.cracked,'1','the toy itself broke')
  assert.equal(silent.ctx.at(-1)[0],'suspended');assert.equal(silent.starts,0);assert.ok(silent.ask,'and the app asks for a tap')
  await sleep(1300)
  const b=await js(`const r=document.querySelector('.actions button').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}`)
  await call('POST',S+'/actions',{actions:[{type:'pointer',id:'f',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',duration:0,...b},{type:'pointerDown',button:0},{type:'pause',duration:60},{type:'pointerUp',button:0}]}]})
  await sleep(700);const heard=await read();t.diagnostic('click: '+JSON.stringify(heard))
  assert.equal(heard.ctx.at(-1)[0],'running');assert.ok(heard.ctx.at(-1)[1]>0,'the clock moves');assert.ok(heard.peak>0,'samples were rendered');assert.equal(heard.early,0);assert.equal(heard.ask,null)
  await js('Q.peak=0;Q.starts=0');await slide();const next=await read();t.diagnostic('next slide: '+JSON.stringify(next))
  assert.ok(next.peak>0&&next.starts>30,'slides are heard without any new activation')
})
