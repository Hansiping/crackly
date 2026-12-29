import React,{useRef,useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import type {Toy,Flavor,ToyEvent,MountToy} from './contract'
import {mountToy as fallback} from './mock'
import {createToySounds} from './toy/sound'
import {photoPrint,textPrint} from './print'
import {matchWorry} from './objects/match'
import {label} from './objects/models'
import type {Worry} from './contract'
import './style.css'
const modules=import.meta.glob<{mountToy:MountToy}>('./toy/index.ts',{eager:true})
const flavors=['strawberry','chocolate','ice'] as const
let audio:AudioContext|undefined
const sounds=createToySounds('strawberry')
function App(){
 const [zh,language]=useState(false),[mute,silence]=useState(false),[idx,select]=useState(0),[broken,open]=useState(false),[stress,write]=useState('')
 const [count,setCount]=useState(()=>{try{return Number(localStorage.cracked)||0}catch{return 0}})
 const [object,setObject]=useState<Worry>()
 const match=matchWorry(stress)
 const names={escape:zh?'退出键':'Esc key',alarm:zh?'闹钟':'Alarm clock',ticket:zh?'门票':'Ticket'}
 const [print,stamp]=useState<HTMLCanvasElement|null>(null)
 const [enabled,enable]=useState(false),[failure,fail]=useState(false)
 const request=useRef(0),file=useRef<HTMLInputElement>(null)
 const ref=useRef<HTMLDivElement>(null),toy=useRef<Toy|null>(null),muted=useRef(false)
 const t=(en:string,cn:string)=>zh?cn:en
 useEffect(()=>{
 const host=ref.current!
 function emit(e:ToyEvent){
 sounds.play(muted.current?undefined:audio,e)
 if(e==='break'){open(true);write('');setCount(c=>c+1);navigator.vibrate?.(22)}
 }
 const mount=modules['./toy/index.ts']?.mountToy??fallback
 try{toy.current=mount(host,'strawberry',emit)}catch{host.replaceChildren();toy.current=fallback(host,'strawberry',emit)}
 enable(!!toy.current.setPrint)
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
 return ()=>{stop();toy.current?.dispose();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop)}
 },[])
 useEffect(()=>{try{localStorage.cracked=String(count)}catch{}},[count])
 function apply(image:HTMLCanvasElement|null){
   request.current++
   fail(false)
   reset(idx)
   write('')
   stamp(image)
   toy.current?.setPrint?.(image)
 }
 async function upload(image?:File){
   if(!image)return
   const id=++request.current
   try{
     const canvas=await photoPrint(image)
     if(id===request.current)apply(canvas)
   }catch{if(id===request.current)fail(true)}
 }
 function makeObject(key:Worry){
   reset(idx,key)
   write('')
 }
 function reset(i:number,key?:Worry){
   request.current++
   if(object||key)toy.current?.setPrint?.(key?label(key):null)
   setObject(key)
   if(key)stamp(null)
   ref.current?.dispatchEvent(new Event('resettoy'));toy.current?.reset(flavors[i] as Flavor,key);sounds.reset(key==='alarm'?'ice':key?'chocolate':flavors[i]);select(i);open(false)}
 return <main><header><b>Crackly</b><button onClick={()=>language(!zh)}>{zh?'EN':'中文'}</button>
 <button onClick={()=>{muted.current=!mute;silence(!mute);if(!mute){void audio?.close();audio=undefined}}}>{mute?t('Muted','静音'):t('Sound on','声音开')}</button></header>
 <section><small>{count} · {t('CRACKS','已捏碎')}</small><h1>{object?names[object]:(zh?['草莓奶油','巧克力流心','冰晶果冻']:['Strawberry Milk','Choco Lava','Crystal Ice'])[idx]}</h1>
 <article><div ref={ref} className="stage"/><strong>{stress}</strong></article>
 <p aria-live="polite">{broken?t('Gone! Squeeze again or reset.','碎啦！继续揉揉或复原'):t('Press and hold to crack','按住玩具，捏碎脆皮')}</p>
 <nav>{flavors.map((f,i)=><button key={f} aria-pressed={!object&&i===idx} onClick={()=>reset(i)}><i className={f}/>{(zh?['草莓','巧克力','冰晶']:['Berry','Cocoa','Ice'])[i]}</button>)}</nav>
 <footer><input maxLength={32} value={stress} onChange={e=>{request.current++;if(print)apply(null);else if(broken||object)reset(idx);write(e.target.value)}} placeholder={t('Add a worry to crush…','写下想捏碎的烦恼…')}/><button onClick={()=>reset(idx,object)}>↻ {t('Reset','复原')}</button></footer>
 {enabled&&<div className="prints">
 <input ref={file} hidden type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
 <button onClick={()=>file.current?.click()}>{t('Use photo','选择照片')}</button>
  {object?<button onClick={()=>reset(idx)}>{t('Back to toys','返回玩具')}</button>:match?<button onClick={()=>makeObject(match)}>{t('Make ','生成')}{names[match]}</button>:print?<button onClick={()=>apply(null)}>{t('Remove print','移除图案')}</button>:
 <button disabled={!stress.trim()} onClick={()=>apply(textPrint(stress.trim()))}>{t('Print worry','印上烦恼')}</button>}
 <p role="status">{!failure&&!print&&!object&&!stress?t('Try “bug”, “Monday” or “tickets”','试试「代码报错」「不想早起」「抢票失败」'):failure?t('Try a JPG or PNG.','请改用 JPG 或 PNG 照片'):t('Center crop · Photos stay on this device','居中裁剪 · 照片仅在本机处理')}</p>
 </div>}
 </section></main>
}
createRoot(document.getElementById('root')!).render(<App/>)
