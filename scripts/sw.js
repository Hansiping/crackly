self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await Promise.all(assets.map(async path=>{
    // Many hosts redirect /index.html to /, so ask for the canonical address.
    const response=await fetch(path==='/index.html'?'/':path,{cache:'reload',redirect:'error'})
    if(!response.ok||response.type!=='basic'||(path!=='/index.html'&&response.headers.get('content-type')?.includes('text/html'))) throw Error(path)
    await cache.put(path,response)
  }))
})()))
// Wait for old clients to close, keeping their hashed chunks available.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('crackly-')&&name!==cacheName)await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(url.origin!==location.origin||event.request.method!=='GET')return
  const path=url.pathname==='/'?'/index.html':url.pathname
  if(!assets.includes(path))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    return (await cache.match(path)) || fetch(event.request)
  })())
})
self.addEventListener('message',event=>{if(event.data==='activate')void self.skipWaiting()})
