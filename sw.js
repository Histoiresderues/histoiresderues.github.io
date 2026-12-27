const VERSION='1.11.7.1', CACHE='hdr-v'+VERSION;
const shell=['./','./index.html',...['style.css','app.js','admin.js','successes.js','stats.js','patrimoine.js','infos.js','layers.js'].map(x=>'./'+x+'?v='+VERSION),'./manifest.json'];
const pins=[...Array.from({length:20},(_,i)=>'district-'+String(i+1).padStart(2,'0')),'abreuvoir','bastille','champs-elysees','chat-peche','concorde','cremieux','daumesnil','dauphine','degres','franchisseur','lutecien','marechal','mouffetard','paix','panoramas','place-du-village','pont-neuf','rivoli','saint-jacques','transporteur','vaugirard','vosges'];
const extras=['./icon-192.png','./icon-512.png',...pins.map(x=>'./'+x+'.webp')];
const absolute=p=>new URL(p,self.registration.scope).href;
const shellURLs=new Set(shell.map(absolute)),extraURLs=new Set(extras.map(absolute));
const data=['data/index-rues.json','data/rues.geojson','data/arrondissements.geojson','data/contours-historiques.json'].map(absolute);
const request=p=>new Request(absolute(p),{cache:'reload'});
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await c.addAll(shell.map(request));
 // Missing optional artwork must never stop the service worker from installing.
 await Promise.allSettled(extras.map(p=>c.add(request(p))));
})()));
self.addEventListener('message',e=>{
 if(e.data?.type==='HDR_GET_VERSION'){if(e.ports?.[0])e.ports[0].postMessage({version:VERSION});return}
 if(e.data?.type==='HDR_ACTIVATE_UPDATE')e.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const current=await caches.open(CACHE);
 const previous=(await caches.keys()).filter(k=>k.startsWith('hdr-')&&k!==CACHE).reverse();
 for(const url of data){try{if(await current.match(url))continue;for(const key of previous){const old=await (await caches.open(key)).match(url);if(old&&old.ok){await current.put(url,old);break}}}catch(err){console.warn('Conservation du cache de données',err)}}
 // Keep the most recent prior shell for tabs still running that release.
 await Promise.all(previous.slice(1).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 // The release manifest and HTML probe must always go to the server.
 if(u.pathname.endsWith('/version.txt')||u.searchParams.has('hdr-probe'))return;
 const isData=data.includes(r.url),isShell=shellURLs.has(r.url),isExtra=extraURLs.has(r.url),nav=r.mode==='navigate';
 if(!isData&&!isShell&&!isExtra&&!nav)return;
 e.respondWith((async()=>{
  const c=await caches.open(CACHE);
  const old=()=>c.match(r);
  const currentPage=()=>c.match(absolute('./index.html'));
  if(nav){
   // A regular launch keeps a coherent installed version. Only a user-approved
   // update navigation bypasses that cache.
   if(!u.searchParams.has('hdr-update')){const page=await currentPage();if(page)return page}
   try{const response=await fetch(r,{cache:'no-store'});if(response.ok)return response;return await currentPage()||response}catch(e){return await currentPage()||Response.error()}
  }
  if(isShell||isExtra){const saved=await old();if(saved)return saved}
  try{const response=await fetch(r);if(response.ok&&(isData||isExtra)){try{await c.put(r,response.clone())}catch(e){}}
   if(response.ok)return response;return await old()||response;
  }catch(e){return await old()||Response.error()}
 })());
});
