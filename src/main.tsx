import React,{useRef,useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import type {Toy,Flavor,ToyEvent,MountToy} from './contract'
import {mountToy as fallback} from './mock'
import './style.css'
const modules=import.meta.glob<{mountToy:MountToy}>('./toy/index.ts',{eager:true})
const flavors=['strawberry','chocolate','ice'] as const
let audio:AudioContext|undefined
function sound(event:ToyEvent){
 if(!audio)return
 const ctx=audio, n=event==='break'?12:event==='crack'?4:1
 for(let i=0;i<n;i++){
 const len=ctx.sampleRate*.08,buf=ctx.createBuffer(1,len,ctx.sampleRate)
 const data=buf.getChannelData(0)
 for(let j=0;j<data.length;j++)data[j]=(Math.random()-.5)*Math.exp(-j/620)*.36
 const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
 filter.frequency.value=n===1?450:1800+Math.random()*5500
 src.buffer=buf;src.connect(filter).connect(ctx.destination);src.start(ctx.currentTime+i*.012)
 }
}
function App(){
 const [zh,language]=useState(false),[mute,silence]=useState(false),[idx,select]=useState(0),[broken,open]=useState(false),[stress,write]=useState('')
 const [count,setCount]=useState(()=>{try{return Number(localStorage.cracked)||0}catch{return 0}})
 const ref=useRef<HTMLDivElement>(null),toy=useRef<Toy|null>(null),muted=useRef(false)
 const t=(en:string,cn:string)=>zh?cn:en
 useEffect(()=>{
 const host=ref.current!
 function emit(e:ToyEvent){
 if(!muted.current)sound(e)
 if(e==='break'){open(true);write('');setCount(c=>c+1);navigator.vibrate?.(22)}
 }
 const mount=modules['./toy/index.ts']?.mountToy??fallback
 try{toy.current=mount(host,'strawberry',emit)}catch{host.replaceChildren();toy.current=fallback(host,'strawberry',emit)}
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
 function reset(i:number){ref.current?.dispatchEvent(new Event('resettoy'));toy.current?.reset(flavors[i] as Flavor);select(i);open(false)}
 return <main><header><b>Crackly</b><button onClick={()=>language(!zh)}>{zh?'EN':'中文'}</button>
 <button onClick={()=>{muted.current=!mute;silence(!mute);if(!mute){void audio?.close();audio=undefined}}}>{mute?t('Muted','静音'):t('Sound on','声音开')}</button></header>
 <section><small>{count} · {t('CRACKS','已捏碎')}</small><h1>{(zh?['草莓奶油','巧克力流心','冰晶果冻']:['Strawberry Milk','Choco Lava','Crystal Ice'])[idx]}</h1>
 <article><div ref={ref} className="stage"/><strong>{stress}</strong></article>
 <p aria-live="polite">{broken?t('Gone! Squeeze again or reset.','碎啦！继续揉揉或复原'):t('Press and hold to crack','按住玩具，捏碎脆皮')}</p>
 <nav>{flavors.map((f,i)=><button key={f} aria-pressed={i===idx} onClick={()=>reset(i)}><i className={f}/>{(zh?['草莓','巧克力','冰晶']:['Berry','Cocoa','Ice'])[i]}</button>)}</nav>
 <footer><input maxLength={32} value={stress} onChange={e=>{if(broken)reset(idx);write(e.target.value)}} placeholder={t('Add a worry to crush…','写下想捏碎的烦恼…')}/><button onClick={()=>reset(idx)}>↻ {t('Reset','复原')}</button></footer></section></main>
}
createRoot(document.getElementById('root')!).render(<App/>)
