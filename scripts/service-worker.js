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

// Safari sends HTTP Range headers for cached audio/media. Serve valid 206
// Partial Content responses so WebKit never rejects offline playback.
async function respondWithRangeSupport(request,cached){
  const range=request.headers.get('range');
  if(!range||!cached)return cached;
  const match=/bytes=(\d*)-(\d*)/.exec(range);
  if(!match)return cached;
  const buffer=await cached.arrayBuffer();
  const total=buffer.byteLength;
  let start=match[1]?Number(match[1]):0;
  let end=match[2]?Math.min(Number(match[2]),total-1):total-1;
  if(!match[1]&&match[2]){
    const suffix=Number(match[2]);
    start=Math.max(0,total-suffix);
    end=total-1;
  }
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||start>=total||start>end){
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}});
  }
  const chunk=buffer.slice(start,end+1);
  const headers=new Headers(cached.headers);
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+total);
  headers.set('Content-Length',String(chunk.byteLength));
  headers.set('Accept-Ranges','bytes');
  return new Response(chunk,{status:206,statusText:'Partial Content',headers});
}

self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const url=req.mode==='navigate'?new URL('index.html',self.registration.scope).href:req.url;
  if(local.has(url))event.respondWith(caches.open(cacheKey).then(async cache=>{
    const cached=await cache.match(url);
    if(!cached)return fetch(req);
    return req.headers.has('range')?respondWithRangeSupport(req,cached):cached;
  }));
});
