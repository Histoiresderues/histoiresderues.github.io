// V1.12.8 — public read caching only. Never touches progression, drafts or write requests.
const hdrPublicCacheKey='hdr-public-read-cache-v128';
let hdrPublicCache={};try{const x=JSON.parse(localStorage.getItem(hdrPublicCacheKey)||'{}');if(x&&typeof x==='object'&&!Array.isArray(x))hdrPublicCache=x}catch{}
const hdrPublicPending=new Map();
const hdrReadKey=(action,params={})=>JSON.stringify([action,Object.entries(params).sort(([a],[b])=>a.localeCompare(b))]);
function hdrReadPeek(action,params={}){const x=hdrPublicCache[hdrReadKey(action,params)];return x&&x.data?.success===true&&Number.isFinite(x.at)?x:null}
function hdrPersistReads(){
 // This quota is private to the read cache: on storage pressure, evict only these copies.
 let entries=Object.entries(hdrPublicCache).sort((a,b)=>b[1].at-a[1].at).slice(0,200),size=0;
 entries=entries.filter(([k,v])=>{const n=JSON.stringify(v).length+k.length;if(size+n>1100000)return false;size+=n;return true});
 hdrPublicCache=Object.fromEntries(entries);
 try{localStorage.setItem(hdrPublicCacheKey,JSON.stringify(hdrPublicCache))}catch(e){try{localStorage.removeItem(hdrPublicCacheKey)}catch{}}
}
function hdrInvalidateReads(predicate){
 for(const k of Object.keys(hdrPublicCache)){let p;try{p=JSON.parse(k)}catch{continue}if(predicate(p[0],Object.fromEntries(p[1])))delete hdrPublicCache[k]}
 for(const [k,item] of hdrPublicPending){const [a,kv]=JSON.parse(k);if(predicate(a,Object.fromEntries(kv))){hdrPublicPending.delete(k);item.controller.abort()}}
 hdrPersistReads()
}
function hdrInvalidateMutation(q){
 if(q.action==='modifier'){hdrInvalidateReads((a,p)=>a==='rue'&&p.id===q.id||a==='secteurs');return}
 if(/^(ajouter|modifier|supprimer)_(photo|point)$/.test(q.action)){
  hdrInvalidateReads(a=>['photos','street_photos','points'].includes(a));
  // Force the next point refresh, but leave the last confirmed marker list visible.
  if(typeof heritageUpdatedAt!=='undefined')heritageUpdatedAt=0;
 }
}
function hdrReadAbort(){return new DOMException('Lecture annulée','AbortError')}
function hdrReadSleep(ms,signal){return new Promise((ok,no)=>{if(signal.aborted)return no(hdrReadAbort());const t=setTimeout(()=>{signal.removeEventListener('abort',cancel);ok()},ms);function cancel(){clearTimeout(t);no(hdrReadAbort())}signal.addEventListener('abort',cancel,{once:true})})}
async function hdrFetchRead(action,params,signal,timeout=14000){
 const url=new URL(API_URL);url.searchParams.set('action',action);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 for(let i=0;i<2;i++){
  if(signal.aborted)throw hdrReadAbort();
  const c=new AbortController(),cancel=()=>c.abort(),timer=setTimeout(cancel,timeout);signal.addEventListener('abort',cancel,{once:true});
  try{
   const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:c.signal});if(!r.ok){const e=Error('HTTP '+r.status);e.permanent=r.status<500&&r.status!==429;throw e}
   const d=await r.json();if(!d.success){const e=Error(d.erreur||'Lecture impossible');e.permanent=!/^Erreur serveur$/.test(e.message);throw e}
   return d;
  }catch(e){if(signal.aborted)throw hdrReadAbort();if(i===1||e.permanent)throw e}
  finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
  await hdrReadSleep(650,signal)
 }
}
function hdrPublicRead(action,params={},options={}){
 const key=hdrReadKey(action,params),old=hdrReadPeek(action,params),signal=options.signal;
 if(signal?.aborted)return Promise.reject(hdrReadAbort());
 if(!options.force&&old&&Date.now()-old.at<(options.ttl??90000))return Promise.resolve(old.data);
 let entry=hdrPublicPending.get(key);
 if(!entry){
  entry={controller:new AbortController(),clients:0};hdrPublicPending.set(key,entry);
  entry.promise=hdrFetchRead(action,params,entry.controller.signal,options.timeout).then(d=>{
   if(entry.controller.signal.aborted)throw hdrReadAbort();
   hdrPublicCache[key]={at:Date.now(),data:d};hdrPersistReads();return d
  }).finally(()=>{if(hdrPublicPending.get(key)===entry)hdrPublicPending.delete(key)});
 }
 entry.clients++;
 return new Promise((ok,no)=>{
  let done=false;
  const finish=(fn,v)=>{if(done)return;done=true;signal?.removeEventListener('abort',cancel);entry.clients--;fn(v)};
  const cancel=()=>{finish(no,hdrReadAbort());if(entry.clients===0){if(hdrPublicPending.get(key)===entry)hdrPublicPending.delete(key);entry.controller.abort()}};
  signal?.addEventListener('abort',cancel,{once:true});
  entry.promise.then(d=>finish(ok,d),e=>finish(no,e));
 });
}
