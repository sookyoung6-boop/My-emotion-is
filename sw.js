// Cache only this app's resources. Journal data stays in localStorage.
const PREFIX='mei-v', VERSION=PREFIX+'1.3.1-inline-1';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','fonts/jua.css','fonts/gaegu.css'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
 const nav=req.mode==='navigate';
 event.respondWith((async()=>{
  const cache=await caches.open(VERSION).catch(()=>null);
  const key=nav?'index.html':req;
  if(!nav&&cache){const hit=await cache.match(req);if(hit)return hit}
  try{
   const response=await fetch(req);
   if(cache&&response.ok&&!response.redirected&&(!nav||response.headers.get('content-type')?.includes('text/html'))){
    const copy=response.clone();event.waitUntil(cache.put(key,copy).catch(()=>{}));
   }
   return response;
  }catch(err){
   if(nav&&cache){const fallback=await cache.match(key);if(fallback)return fallback}
   throw err
  }
 })());
});
