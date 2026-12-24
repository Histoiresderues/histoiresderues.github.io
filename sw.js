const CACHE='hdr-v1.11.6.2';
const shell=['./','./index.html','./style.css?v=1.11.6.2','./app.js?v=1.11.6.2','./admin.js?v=1.11.6.2','./stats.js?v=1.11.6.2','./patrimoine.js?v=1.11.6.2','./infos.js?v=1.11.6.2','./layers.js?v=1.11.6.2','./manifest.json','./assets/icon-192.png','./assets/icon-512.png'];
const data=['data/index-rues.json','data/rues.geojson','data/arrondissements.geojson','data/contours-historiques.json'].map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(shell))));
self.addEventListener('message',e=>{if(e.data?.type==='HDR_ACTIVATE_UPDATE')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith('hdr-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;
const isData=data.includes(r.url);const isShell=shell.some(p=>new URL(p,self.registration.scope).href===r.url);if(!isData&&!isShell&&r.mode!=='navigate')return;
e.respondWith((async()=>{const c=await caches.open(CACHE);try{const response=await fetch(r);if(response.ok&&isData){try{await c.put(r,response.clone())}catch{}}if(response.ok)return response;const old=await c.match(r);return old||response;}catch{ return await c.match(r)||(r.mode==='navigate'?await c.match('./index.html'):null)||Response.error();}})());});
