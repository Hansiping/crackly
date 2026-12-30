import React,{useRef,useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import type {Toy,ToyEvent,MountToy} from './contract'
import {mountToy as fallback} from './mock'
import {createToySounds,confirmSound} from './toy/sound'
import {textPrint} from './print'
import {matchWorry} from './objects/match'
import {label} from './objects/models'
import {change, destination, initial, type Cycle, type Model} from './print-cycle'
import type {Worry} from './contract'
import './style.css'
// Show an early hint on likely iOS WebKit devices. The actual audio state decides when to hide it.
const tapOnly=!!window.AudioContext && !!window.CSS?.supports('-webkit-touch-callout','none')
const debugAudio=(import.meta.env.DEV||import.meta.env.VITE_AUDIO_DEBUG==='1') && new URLSearchParams(location.search).has('audio-debug')
if(debugAudio)void import('./dev/audio-debug').then(m=>m.mountAudioDebug(()=>audio))
const modules=import.meta.glob<{mountToy:MountToy}>('./toy/index.ts',{eager:true})
const worries=['alarm','limit','heart'] as const
const flavors=['strawberry','chocolate','ice'] as const
let audio:AudioContext|undefined
// iOS can route Web Audio as ambient sound, silenced by the ringer switch.
const session=(navigator as Navigator & {audioSession?:{type:string}}).audioSession
function route(type:'playback'|'auto'){
 try{if(session && session.type!==type)session.type=type}catch{/* Optional Safari API */}
}
const sounds=createToySounds('strawberry')
const labels=new Map<Worry,HTMLCanvasElement>()
/** Always a copy: textPrint() draws on the canvas it is given, so a shared one would keep old worries. */
function labelFor(key:Worry){
 let c=labels.get(key)
 if(!c)labels.set(key,c=label(key))
 const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height
 copy.getContext('2d')!.drawImage(c,0,0)
 return copy
}
/** Home-screen apps are resumed, not reloaded, so ask for updates on start and whenever we become visible. */
function watchUpdates(found:(worker:ServiceWorker)=>void){
 if(!import.meta.env.PROD||!('serviceWorker' in navigator))return
 const sw=navigator.serviceWorker
 // The very first install also fires controllerchange; only later ones are upgrades.
 let had=!!sw.controller,reg:ServiceWorkerRegistration|undefined,gone=false
 const check=()=>{if(!document.hidden)void reg?.update().catch(()=>{})}
 const swap=()=>{if(had)location.reload();else had=true}
 sw.addEventListener('controllerchange',swap);document.addEventListener('visibilitychange',check)
 sw.register('/sw.js',{updateViaCache:'none'}).then(r=>{
  if(gone)return
  reg=r
  const ready=()=>{if(r.waiting&&sw.controller)found(r.waiting)}
  r.addEventListener('updatefound',()=>r.installing?.addEventListener('statechange',ready))
  ready();check()
 }).catch(error=>console.warn('Offline mode unavailable',error))
 return ()=>{gone=true;sw.removeEventListener('controllerchange',swap);document.removeEventListener('visibilitychange',check)}
}
function App(){
 const [zh,language]=useState(navigator.language.startsWith('zh')),[mute,silence]=useState(false),[stress,write]=useState('')
 const [focus,immerse]=useState(false),[fresh,offer]=useState<ServiceWorker|null>(null)
 useEffect(()=>watchUpdates(offer),[])
 const pending=useRef<{event:ToyEvent,until:number}|null>(null)
 // The browser is still withholding sound and is waiting for a tap.
 const [locked,setLocked]=useState(tapOnly && !navigator.userActivation?.hasBeenActive)
 const lockedNow=useRef(locked),probe=useRef<number|undefined>(undefined)
 function lock(value:boolean){lockedNow.current=value;setLocked(value)}
 const [count,setCount]=useState(()=>{try{return Number(localStorage.cracked)||0}catch{return 0}})
 const [cycle,renderCycle]=useState(initial)
 const current=useRef(initial)
 const fade=useRef<number|undefined>(undefined)
 const {model,ink,broken,released}=cycle
 const object=model==='alarm'||model==='heart'||model==='limit'?model:undefined
 const match=matchWorry(stress)
 const target=destination(cycle,match)
 const titles:Record<Model,string>=zh?
   {limit:'Codex 额度用完了',alarm:'再睡五分钟',heart:'水晶爱心',strawberry:'草莓奶油',chocolate:'巧克力流心',ice:'冰晶果冻'}:
   {limit:'Codex Limit',alarm:'Five More Minutes',heart:'Crystal Heart',strawberry:'Strawberry Milk',chocolate:'Choco Lava',ice:'Crystal Ice'}
 const names:Record<Model,string>=zh?
   {limit:'额度卡',alarm:'闹钟',heart:'爱心',strawberry:'草莓',chocolate:'巧克力',ice:'冰晶'}:
   {limit:'Limit',alarm:'Alarm',heart:'Heart',strawberry:'Berry',chocolate:'Cocoa',ice:'Ice'}
 const [enabled,enable]=useState(false)
 const [editing,edit]=useState(false)
 const ref=useRef<HTMLDivElement>(null),toy=useRef<Toy|null>(null),muted=useRef(false)
 const t=(en:string,cn:string)=>zh?cn:en
 function closeAudio(){
   pending.current=null
   const ctx=audio
   audio=undefined
   if(ctx){ctx.onstatechange=null;void ctx.close().catch(()=>{})}
   route('auto')
 }
 function unlock(check=false){
   if(muted.current||!window.AudioContext)return
   try{
     route('playback')
     if(!audio||audio.state==='closed')audio=new AudioContext()
     const ctx=audio
     let confirmed=false
     function confirm(){
       if(!confirmed)confirmSound(ctx)
       confirmed=true
     }
     function ready(){
       if(audio!==ctx || ctx.state!=='running')return
       const asked=lockedNow.current,last=pending.current
       if(asked)lock(false)
       pending.current=null
       if(last && performance.now()<last.until)sounds.play(ctx,last.event)
       else if(asked)confirm() // Answer the tap we asked for.
     }
     ctx.onstatechange=ready
     function resumed(){
       ready()
       if(check && audio===ctx && ctx.state==='running')confirm()
     }
     if(ctx.state==='running')resumed()
     else void ctx.resume().then(resumed).catch(()=>{})
   }catch{/* Keep the toy playable if the browser blocks audio. */}
 }
 function toggleSound(){
   if(!muted.current){
     muted.current=true
     silence(true)
     closeAudio()
   }else{
     // A context interrupted by a call or a tab change can stick on iOS.
     if(audio)closeAudio()
     muted.current=false
     silence(false)
     unlock(true)
   }
 }
 useEffect(()=>{
 const host=ref.current!
 function escape(e:KeyboardEvent){if(e.key==='Escape')immerse(false)}
 window.addEventListener('keydown',escape)
 function emit(e:ToyEvent){
 const live=!muted.current && audio?.state==='running'?audio:undefined
 // Touch authorization can arrive between pointerup and touchend. Keep one
 // break until audio runs, even if the player holds the broken toy for a while.
 const waitingForBreak=pending.current?.event==='break'
 if(e==='release' && waitingForBreak){
   pending.current!.until=performance.now()+1200
   if(live){
     pending.current=null
     sounds.play(live,'break')
   }
 }else if(e==='release' && !live && pending.current?.event==='press' && performance.now()<pending.current.until){
   // The first tap unlocks sound as it lifts. Let it answer with the press (the clock rings), not the tiny release.
   sounds.play(undefined,e)
 }else{
   pending.current=live||muted.current||e==='crack'?null:
     {event:e,until:e==='break'?Infinity:performance.now()+800}
   sounds.play(live,e)
 }
 if(e==='break'&&!current.current.broken){
   const next=change(current.current,{type:'break'})
   current.current=next
   renderCycle(next)
   if(next.released){
     write('')
     // Give the lettering a moment to scatter. Reset and selection cancel this timer.
     fade.current=window.setTimeout(()=>paint(next),420)
   }
   setCount(c=>c+1)
   navigator.vibrate?.(22)
 }
 }
 // A new gesture must never authorize the previous swipe's sound.
 function begin(event:Event){
   pending.current=null
   const toy=current.current
   if(lockedNow.current && !muted.current && toy.model==='alarm' && !toy.broken &&
      event.target instanceof Element && event.target.closest('.actions .tap')){
     pending.current={event:'press',until:performance.now()+800}
   }
 }
 window.addEventListener('pointerdown',begin,true)
 window.addEventListener('keydown',begin,true)
 function gesture(event:Event){
   if(event.target instanceof Element && event.target.closest('.sound'))return
   unlock()
   if(event.type==='touchstart')return
   // Ask for a tap only after a finished gesture has really failed to start the context.
   clearTimeout(probe.current)
   probe.current=window.setTimeout(()=>{if(!muted.current && window.AudioContext && audio?.state!=='running')lock(true)},350)
 }
 for(const type of ['touchstart','touchend','pointerup','click','keydown'])window.addEventListener(type,gesture,true)
 const mount=modules['./toy/index.ts']?.mountToy??fallback
 try{toy.current=mount(host,'strawberry',emit,worries[0])}catch{host.replaceChildren();toy.current=fallback(host,'strawberry',emit)}
 enable(!!toy.current.setPrint)
 show(toy.current.setPrint?initial:{...initial,model:'strawberry'})
 let id=-1,frame=0,x=.5,y=.5,start=0,a=0,b=0
 function tick(){
 const force=(performance.now()-start)/900+Math.min(.25,Math.hypot(x-a,y-b))
 toy.current?.squeeze(x,y,Math.min(1,Math.max(.01,force)))
 frame=requestAnimationFrame(tick)
 }
 function move(e:PointerEvent){
 if(e.pointerId!==id)return
 const r=host.getBoundingClientRect(),clip=(v:number)=>Math.max(0,Math.min(1,v))
 x=clip((e.clientX-r.left)/r.width);y=clip((e.clientY-r.top)/r.height)
 }
 function stop(){if(id===-1)return;id=-1;cancelAnimationFrame(frame);toy.current?.squeeze(x,y,0)}
 host.onpointerdown=e=>{
 if(id!==-1||e.button!==0)return
 unlock()
 id=e.pointerId;host.setPointerCapture(id);move(e);a=x;b=y;start=performance.now();tick()
 }
 host.onpointermove=move
 host.onpointerup=e=>{if(id===e.pointerId)stop()}
 function cancel(){stop();pending.current=null}
 host.onpointercancel=host.onlostpointercapture=e=>{if(id===e.pointerId)cancel()}
 window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',cancel)
 host.addEventListener('resettoy',stop)
 return ()=>{
 window.removeEventListener('pointerdown',begin,true)
 window.removeEventListener('keydown',begin,true)
 for(const type of ['touchstart','touchend','pointerup','click','keydown'])window.removeEventListener(type,gesture,true);closeAudio();clearTimeout(probe.current);clearTimeout(fade.current);stop();window.removeEventListener('keydown',escape);toy.current?.dispose();window.removeEventListener('blur',cancel);document.removeEventListener('visibilitychange',cancel)}
 },[])
 useEffect(()=>{try{localStorage.cracked=String(count)}catch{}},[count])
 function paint(next:Cycle){
   const key=next.model
   const base=key==='alarm'||key==='limit'?labelFor(key):null
   toy.current?.setPrint?.(next.ink?textPrint(next.ink,base):base)
 }
 function show(next:Cycle){
   clearTimeout(fade.current)
   ref.current?.dispatchEvent(new Event('resettoy'))
   pending.current=null
   current.current=next
   renderCycle(next)
   const key=next.model
   const special=key==='alarm'||key==='heart'||key==='limit'
   paint(next)
   toy.current?.reset(special?'strawberry':key,special?key:undefined)
   sounds.reset(key==='heart'?'ice':special?'strawberry':key,special?key:undefined)
 }
 function clear(){
   write('')
   if(ink)show(change(cycle,{type:'clear'}))
 }
 const payoff={
   limit:t('Limit crushed · ∞ Unlimited vibes','额度提示已捏碎 · ∞ 快乐不限量'),
   alarm:t('Five more minutes…','再睡五分钟…'),
   heart:t('You’ll be okay ♡','一切都会好起来的 ♡')
 }
 function submit(){
   if(ink||!stress.trim())return
   if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
   show(change(cycle,{type:'submit',model:target,text:stress}))
   write('')
 }
 useEffect(()=>{
   if(!editing)return
   const viewport=window.visualViewport
   const root=ref.current?.closest('main')
   function fit(){
     const height=viewport?.height??window.innerHeight
     root?.style.setProperty('--visible',height+'px')
   }
   fit()
   viewport?.addEventListener('resize',fit)
   return ()=>{viewport?.removeEventListener('resize',fit);root?.style.removeProperty('--visible')}
 },[editing])
 const prompt=editing&&!ink
 const askTap=locked&&!mute
 return <main data-prompt={prompt} className={focus?'focus':''} data-look={model}>
 {fresh&&<button className="update" onClick={()=>fresh.postMessage('activate')}>{t('New version · tap to refresh','有新版本，点此刷新')}</button>}
 <header><b>Crackly</b><button onClick={()=>language(!zh)}>{zh?'EN':'中文'}</button>
 <button className="sound" aria-pressed={!mute&&!!window.AudioContext} onClick={toggleSound} disabled={!window.AudioContext}>
 {!window.AudioContext?t('No audio','不支持音频'):mute?t('Muted','静音'):t('Sound on','声音开')}</button>
 <button className="zoom" aria-label={t(focus?'Exit focus':'Focus mode',focus?'退出沉浸':'沉浸模式')} aria-pressed={focus} onClick={()=>immerse(!focus)}>
 {focus?'×':<svg viewBox="0 0 24 24" width="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>}</button></header>
 <section>
 {enabled&&<form autoComplete="off" onSubmit={e=>{e.preventDefault();submit()}}>
 <input type="text" inputMode="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" readOnly={!!ink}
   onFocus={()=>edit(!ink)} onBlur={()=>edit(false)} aria-label={t("Worry","烦恼")} maxLength={32} value={ink||stress}
   onChange={e=>write(e.target.value)} placeholder={t('Write a worry…','写下想捏碎的烦恼…')}/>
 {(ink||stress)&&<button className="clear" type="button" onClick={clear} aria-label={t('Clear worry','清除烦恼')}>×</button>}
 {!ink&&<button type="submit" disabled={!stress.trim()}>{!stress.trim()?t('Print','印上去'):target==='limit'?t('Make limit card','生成额度卡'):t('Print on '+names[target],'印在'+names[target]+'上')}</button>}
 </form>}

  <small>{count} · {t('CRACKS','已捏碎')}</small>
 <h1>{prompt?t('What’s on your mind?','想捏碎什么烦恼？'):titles[model]}</h1>
 {prompt&&<div className="hint">{target!=='limit'&&<img alt="" src={'/toys/'+target+'.webp'}/>}
 <p>{target==='limit'?t('The limit card has a fixed message.','额度卡使用固定提示，不印自定义文字'):t('Print on '+names[target]+' · Clears when crushed','将印在'+names[target]+'上 · 捏碎后消失')}</p></div>}
 <article><div ref={ref} className="stage"/>
 {!prompt&&broken&&object==='limit'&&<span className="reward">∞</span>}</article>
 <div className="actions"><p aria-live="polite" className={askTap?'tap':undefined}>{askTap?
 broken?t('No sound yet? Tap once','还没声音？轻点一下就好'):
 object==='alarm'?t('Tap to wake me up','轻点叫醒闹钟'):t('Tap once for sound, then squeeze','轻点一下开声，再揉捏'):
 released?t('Worry crushed. Take a breath ♡','烦恼已捏碎，辛苦啦 ♡'):
 broken?(object?payoff[object]:t('Gone! Squeeze again or reset.','碎啦！继续揉揉或复原')):
 ink?t('Printed on '+names[model]+' · Hold to crush','已印在'+names[model]+'上 · 长按捏碎'):
 object==='alarm'&&!mute?t('Now crush me. Five more minutes.','捏碎它，再睡五分钟。'):t('Press and hold to crack','按住玩具，捏碎脆皮')}</p>
 <button onClick={()=>show(change(cycle,{type:'reset'}))}>↻ {released?t('Again','再捏一次'):t('Reset','复原')}</button></div>
 <nav aria-label={t("Toys","玩具")}>
 {[...(enabled?worries:[]),...flavors].map(key=><button key={key} disabled={!!ink&&key==='limit'} aria-pressed={model===key} onClick={()=>show(change(cycle,{type:'select',model:key}))}>
 <img alt="" src={'/toys/'+key+'.webp'}/>{names[key]}</button>)}
 </nav>
 {enabled?<div className="prints">
 {!prompt&&ink&&<p role="status">{t('Switch toys or reset to keep the text. Crush or × to clear. Limit card excluded.','换款、复原都保留文字，捏碎或点 × 清除。额度卡除外。')}</p>}
 {!prompt&&object==='limit'&&<p role="status">{t('Toy only · No effect on your actual usage limit','仅供解压，不影响真实额度')}</p>}
 </div>:<p>{t('Enable WebGL 2 for 3D toys','开启 WebGL 2 体验 3D 玩具')}</p>}
 </section></main>
}
createRoot(document.getElementById('root')!).render(<App/>)
