import React,{useRef,useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import type {Toy,ToyEvent,MountToy} from './contract'
import {mountToy as fallback} from './mock'
import {createToySounds} from './toy/sound'
import {textPrint} from './print'
import {matchWorry} from './objects/match'
import {label} from './objects/models'
import type {Worry} from './contract'
import './style.css'
const modules=import.meta.glob<{mountToy:MountToy}>('./toy/index.ts',{eager:true})
const worries=['alarm','limit','heart'] as const
const flavors=['strawberry','chocolate','ice'] as const
let audio:AudioContext|undefined
const sounds=createToySounds('strawberry')
function App(){
 const [zh,language]=useState(navigator.language.startsWith('zh')),[mute,silence]=useState(false),[idx,select]=useState(0),[broken,open]=useState(false),[stress,write]=useState('')
 const [focus,immerse]=useState(false)
 const [count,setCount]=useState(()=>{try{return Number(localStorage.cracked)||0}catch{return 0}})
 const [object,setObject]=useState<Worry|undefined>(worries[0])
 const match=matchWorry(stress)
 const names={limit:zh?'Codex 额度用完了':'Codex Limit',alarm:zh?'再睡五分钟':'Five More Minutes',heart:zh?'水晶爱心':'Crystal Heart'}
 const [print,stamp]=useState<HTMLCanvasElement|null>(null)
 const [enabled,enable]=useState(false)
 const [editing,edit]=useState(false)
 const ref=useRef<HTMLDivElement>(null),toy=useRef<Toy|null>(null),muted=useRef(false)
 const t=(en:string,cn:string)=>zh?cn:en
 useEffect(()=>{
 const host=ref.current!
 function escape(e:KeyboardEvent){if(e.key==='Escape')immerse(false)}
 window.addEventListener('keydown',escape)
 function emit(e:ToyEvent){
 sounds.play(muted.current?undefined:audio,e)
 if(e==='break'){open(true);write('');setCount(c=>c+1);navigator.vibrate?.(22)}
 }
 const mount=modules['./toy/index.ts']?.mountToy??fallback
 try{toy.current=mount(host,'strawberry',emit)}catch{host.replaceChildren();toy.current=fallback(host,'strawberry',emit)}
 enable(!!toy.current.setPrint)
 if(toy.current.setPrint) reset(0,worries[0])
 else setObject(undefined)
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
 if(!muted.current&&window.AudioContext){audio??=new AudioContext();void audio.resume()}
 id=e.pointerId;host.setPointerCapture(id);move(e);a=x;b=y;start=performance.now();tick()
 }
 host.onpointermove=move
 host.onpointerup=host.onpointercancel=host.onlostpointercapture=e=>{if(id===e.pointerId)stop()}
 window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop)
 host.addEventListener('resettoy',stop)
 return ()=>{stop();window.removeEventListener('keydown',escape);toy.current?.dispose();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop)}
 },[])
 useEffect(()=>{try{localStorage.cracked=String(count)}catch{}},[count])
 function apply(image:HTMLCanvasElement|null){
   reset(idx)
   write('')
   stamp(image)
   toy.current?.setPrint?.(image)
 }
 function makeObject(key:Worry){
   reset(idx,key)
   write('')
 }
 function reset(i:number,key?:Worry){
   ref.current?.dispatchEvent(new Event('resettoy'))
   if(object||key)toy.current?.setPrint?.(key&&key!=='heart'?label(key):null)
   setObject(key)
   if(key)stamp(null)
   toy.current?.reset(flavors[i],key)
   sounds.reset(key==='heart'?'ice':key?'strawberry':flavors[i],key)
   select(i)
   open(false)
 }
 const payoff={
   limit:t('Limit crushed · ∞ Unlimited vibes','额度提示已捏碎 · ∞ 快乐不限量'),
   alarm:t('Five more minutes…','再睡五分钟…'),
   heart:t('You’ll be okay ♡','一切都会好起来的 ♡')
 }
 function submit(){
   if(!stress.trim())return
   if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
   if(match)makeObject(match)
   else if(stress.trim())apply(textPrint(stress.trim()))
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
 const prompt=editing
 return <main data-prompt={prompt} className={focus?'focus':''} data-look={object??flavors[idx]}>
 <header><b>Crackly</b><button onClick={()=>language(!zh)}>{zh?'EN':'中文'}</button>
 <button aria-pressed={!mute} onClick={()=>{muted.current=!mute;silence(!mute);if(!mute){void audio?.close();audio=undefined}}}>{mute?t('Muted','静音'):t('Sound on','声音开')}</button>
 <button className="zoom" aria-label={t(focus?'Exit focus':'Focus mode',focus?'退出沉浸':'沉浸模式')} aria-pressed={focus} onClick={()=>immerse(!focus)}>
 {focus?'×':<svg viewBox="0 0 24 24" width="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>}</button></header>
 <section>
 {enabled&&<form autoComplete="off" onSubmit={e=>{e.preventDefault();submit()}}>
 <input type="text" inputMode="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onFocus={()=>edit(true)} onBlur={()=>edit(false)} aria-label={t("Worry","烦恼")} maxLength={32} value={stress} onChange={e=>{write(e.target.value)}} placeholder={t('Out of tokens? Heartbreak?','写下烦恼，试试「失恋」')}/>
 <button disabled={!stress.trim()}>{match?t('Make toy','生成玩具'):t('Print','印上去')}</button>
 </form>}

  <small>{count} · {t('CRACKS','已捏碎')}</small>
 <h1>{prompt?t('What’s on your mind?','想捏碎什么烦恼？'):object?names[object]:(zh?['草莓奶油','巧克力流心','冰晶果冻']:['Strawberry Milk','Choco Lava','Crystal Ice'])[idx]}</h1>
 {prompt&&<div className="hint">{match!=="limit"&&<img alt="" src={'/toys/'+(match==='heart'?'heart':'alarm')+'.webp'}/> }<p>{match?names[match]:t('Try “Monday” to make an alarm clock','输入「不想早起」，生成闹钟')}</p></div>}
 <article><div ref={ref} className="stage"/>{!prompt&&<strong>{stress}</strong>}

 {!prompt&&broken&&object==='limit'&&<span className="reward">∞</span>}</article>
 <div className="actions"><p aria-live="polite">{broken?(object?payoff[object]:t('Gone! Squeeze again or reset.','碎啦！继续揉揉或复原')):t('Press and hold to crack','按住玩具，捏碎脆皮')}</p>
 <button onClick={()=>{write('');reset(idx,object)}}>↻ {t('Reset','复原')}</button></div>
 <nav aria-label={t("Toys","玩具")}>
 {enabled&&worries.map((key,i)=><button key={key} aria-pressed={object===key} onClick={()=>makeObject(key)}>
 <img alt="" src={'/toys/'+key+'.webp'}/>{(zh?['闹钟','额度','爱心']:['Alarm','Limit','Heart'])[i]}</button>)}
 {flavors.map((f,i)=><button key={f} aria-pressed={!object&&i===idx} onClick={()=>{write('');reset(i)}}><img alt="" src={'/toys/'+f+'.webp'}/>{(zh?['草莓','巧克力','冰晶']:['Berry','Cocoa','Ice'])[i]}</button>)}
 </nav>
 {enabled?<div className="prints">
 {print&&<button onClick={()=>apply(null)}>{t('Remove print','移除图案')}</button>}
 {!prompt&&object==='limit'&&<p role="status">{t('Toy only · No effect on your actual usage limit','仅供解压，不影响真实额度')}</p>}
 </div>:<p>{t('Enable WebGL 2 for 3D toys','开启 WebGL 2 体验 3D 玩具')}</p>}
 </section></main>
}
createRoot(document.getElementById('root')!).render(<App/>)

if(import.meta.env.PROD && 'serviceWorker' in navigator){
 navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(error=>console.warn('Offline mode unavailable',error))
}
