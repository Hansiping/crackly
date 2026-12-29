import type {MountToy} from './contract'
export const mountToy:MountToy=(host,flavor,emit)=>{
 const body=document.createElement('div')
 body.className='fruit'
 body.innerHTML='<div class="leaves"></div><div class="fissure"></div>'
 host.append(body)
 let down=false, cracked=false, broken=false
 function reset(f=flavor){
   flavor=f
   down=cracked=broken=false
   body.className='fruit '+f
   body.style.transform=''
 }
 reset()
 return {reset,dispose(){body.remove()},squeeze(x,y,p){
  if(p>0&&!down){down=true;emit('press')}
  if(p>=.45&&!cracked){cracked=true;body.classList.add('cracked');emit('crack')}
  if(p>=.85&&!broken){broken=true;body.classList.add('broken');emit('break')}
  if(!p&&down){down=false;emit('release')}
  body.style.transform='rotate('+((x-.5)*20*p)+'deg) scale('+(1+p*.17)+','+(1-p*.33)+')'
 }}
}
