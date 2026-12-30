/**
 * On-device audio diagnosis. Never part of a normal production build.
 *   npm run dev -- --host            then open http://<computer>:5173/?audio-debug on the phone
 *   VITE_AUDIO_DEBUG=1 npm run build  for a private preview build
 *   ?audio-debug=matrix              also starts a throwaway context in touchstart, touchmove and touchend, to see which one the browser accepts
 *
 * "level" is what Web Audio renders. No script can tell whether the speaker is audible: the ringer switch, volume and Bluetooth stay invisible.
 */
export function mountAudioDebug(current:()=>AudioContext|undefined){
  const born=performance.now(), lines:string[]=[], matrix=new URLSearchParams(location.search).get('audio-debug')==='matrix'
  const box=document.createElement('div'), head=document.createElement('pre'), log=document.createElement('pre'), copy=document.createElement('button')
  // The panel must not take the touches it is here to observe.
  box.style.cssText='position:fixed;inset:auto 0 0 0;max-height:42vh;overflow:hidden;z-index:99;padding:6px 8px;background:#201018e8;color:#ffe;font:10px/1.35 ui-monospace,monospace;pointer-events:none'
  head.style.cssText=log.style.cssText='margin:0;white-space:pre-wrap;font:inherit'
  copy.textContent='select log';copy.style.cssText='pointer-events:auto;position:absolute;right:6px;top:6px;min-height:0;padding:4px 8px;font:inherit;color:#201018'
  copy.onclick=()=>getSelection()?.selectAllChildren(log)
  log.style.userSelect='text';log.style.webkitUserSelect='text';log.style.pointerEvents='auto'
  box.append(head,copy,log);document.body.append(box)
  head.style.paddingRight='76px'
  const now=()=>((performance.now()-born)/1000).toFixed(2).padStart(6)
  function say(text:string){lines.push(now()+' '+text);if(lines.length>400)lines.shift();log.textContent=lines.slice(-14).join('\n')}

  // Meter whatever is wired to a live destination.
  const meters=new WeakMap<BaseAudioContext,AnalyserNode>(), connect=AudioNode.prototype.connect as (...a:unknown[])=>unknown
  AudioNode.prototype.connect=function(this:AudioNode,...a:unknown[]){
    const ctx=this.context
    if(a[0]===ctx.destination && ctx instanceof AudioContext && !(this instanceof AnalyserNode)){
      let m=meters.get(ctx)
      if(!m){meters.set(ctx,m=ctx.createAnalyser());m.fftSize=2048}
      connect.call(this,m)
    }
    return connect.apply(this,a)
  } as typeof AudioNode.prototype.connect
  const data=new Float32Array(2048)
  let clock=0, moving=false, peak=0, state=''
  function sample(){
    const ctx=current(), m=ctx&&meters.get(ctx)
    if(m){m.getFloatTimeDomainData(data);let p=0;for(const v of data)p=Math.max(p,Math.abs(v));if(p>.001&&peak<=.001)say('SIGNAL starts');peak=p}else peak=0
    const s=ctx?.state??'none'
    if(s!==state){say('context '+(state||'none')+' → '+s);state=s}
  }
  setInterval(sample,40)
  setInterval(()=>{
    const ctx=current(), t=ctx?.currentTime??0, out=ctx?.getOutputTimestamp?.().contextTime
    moving=t>clock;clock=t
    const route=(navigator as Navigator&{audioSession?:{type:string,state?:string}}).audioSession, act=navigator.userActivation
    head.textContent=`context ${state} · clock ${t.toFixed(2)} ${moving?'moving':'STOPPED'} · output ${out?.toFixed(2)??'n/a'} · level ${peak.toFixed(3)}\n`+
      `activation now ${act?.isActive??'n/a'} ever ${act?.hasBeenActive??'n/a'} · session ${route?route.type+' '+(route.state??''):'n/a'} · cache ${worker}`
  },250)
  let worker='…'
  void (async()=>{
    const reg=await navigator.serviceWorker?.getRegistration().catch(()=>undefined)
    const names=await window.caches?.keys().catch(()=>[])??[]
    worker=(names.join(' ')||'none')+(reg?.waiting?' · NEWER VERSION WAITING':'')
    say('script '+(document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('/').pop()??'?')+' · '+worker)
  })()

  function trial(where:string){
    if(!matrix)return
    const ctx=new AudioContext();void ctx.resume().catch(()=>{})
    setTimeout(()=>{say(`  trial in ${where}: ${ctx.state}, clock ${ctx.currentTime>0?'moving':'stopped'}`);void ctx.close()},350)
  }
  let x=0,y=0,at=0,far=0,many=false,tried=false
  const point=(e:TouchEvent)=>e.touches[0]??e.changedTouches[0]
  const flag=()=>`active ${navigator.userActivation?.isActive??'n/a'}`
  addEventListener('touchstart',e=>{const t=point(e);x=t.clientX;y=t.clientY;at=performance.now();far=0;many=e.touches.length>1;tried=false;say('touchstart '+flag());trial('touchstart')},{capture:true,passive:true})
  addEventListener('touchmove',e=>{const t=point(e);far=Math.max(far,Math.abs(t.clientX-x),Math.abs(t.clientY-y));many||=e.touches.length>1;if(!tried&&far>10){tried=true;say('touchmove '+flag());trial('touchmove')}},{capture:true,passive:true})
  addEventListener('touchend',()=>{
    const ms=performance.now()-at, tap=!many&&far<=45&&ms<=750
    say(`touchend ${flag()} · moved ${far.toFixed(0)} px, ${ms.toFixed(0)} ms → WebKit rule says ${tap?'TAP':'not a tap'}`);trial('touchend')
  },{capture:true,passive:true})
  for(const type of ['pointerup','click','touchcancel','pointercancel'])addEventListener(type,()=>say(type+' '+flag()),true)
  document.addEventListener('visibilitychange',()=>say('page '+document.visibilityState))
}
