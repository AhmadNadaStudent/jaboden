// Vite prepends the build fingerprint and the complete list of local resources.
const prefix='jaboden-offline-'+self.registration.scope;
const cacheKey=prefix+version;
const urls=files.map(file=>new URL(file,self.registration.scope).href);
const local=new Set(urls);

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheKey);
  // Bound concurrent requests on phones. A failed install keeps the previous
  // worker and its cache active. Never serve a partially downloaded bank.
  for(let i=0;i<urls.length;i+=12){
    await cache.addAll(urls.slice(i,i+12).map(url=>new Request(url,{cache:'reload'})));
  }
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith(prefix)&&key!==cacheKey)await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const url=req.mode==='navigate'?new URL('index.html',self.registration.scope).href:req.url;
  if(local.has(url))event.respondWith(caches.open(cacheKey).then(async cache=>await cache.match(url)||fetch(req)));
});
