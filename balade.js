// Balade patrimoniale : sélection locale, routage piéton IGN sur les coordonnées publiques des étapes.
(function(){
 const dlg=$('hdr-walk-dialog'),form=$('hdr-walk-form'),sectors=$('hdr-walk-sectors'),output=$('hdr-walk-result'),status=$('hdr-walk-status'),preview=$('hdr-walk-map');
 let duration=60,route=null,mini=null,activeLayer=null,request=null,busy=false;
 const saved=hdrRead('hdr-walk-options-v128',{});if([30,60,90,120].includes(saved.duration))duration=saved.duration;
 $('hdr-walk-duration').value=String(duration);
 for(let i=1;i<=20;i++){const l=document.createElement('label'),c=document.createElement('input'),s=document.createElement('span');c.type='checkbox';c.value='S'+String(i).padStart(2,'0');c.checked=Array.isArray(saved.sectors)?saved.sectors.includes(c.value):false;s.textContent=i+(i===1?'er':'e');l.append(c,s);sectors.append(l)}
 const selectedSectors=()=>[...sectors.querySelectorAll('input:checked')].map(c=>c.value);
 function setStatus(s){status.textContent=s}
 function clearMini(){if(mini){mini.remove();mini=null}}
 function stopRoute(){
  if(activeLayer){activeLayer.remove();activeLayer=null}
  $('hdr-walk-end').hidden=true;
  const banner=$('mapstatus');
  if(banner.querySelector('.hdr-walk-map-message'))banner.replaceChildren();
 }
 function showRouteBanner(){
  const banner=$('mapstatus'),message=document.createElement('span'),close=document.createElement('button');
  message.className='hdr-walk-map-message';message.textContent='Balade : '+route.stops.length+' étapes. Ouvre les POI à ton rythme.';
  close.className='hdr-walk-map-close';close.type='button';close.textContent='×';close.setAttribute('aria-label','Terminer la balade');
  close.onclick=stopRoute;banner.replaceChildren(message,close);
 }
 function open(){
  if(!dlg.open)dlg.showModal();
  $('hdr-walk-gps').textContent=walkWatch!==null?'Arrêter le suivi GPS':'Suivre ma position (mode libre)';
  if(route)requestAnimationFrame(renderMini);
 }
 $('walk-toggle').onclick=open;
 $('hdr-walk-close').onclick=()=>dlg.close();
 $('hdr-walk-gps').onclick=()=>{dlg.close();hdrToggleGpsWalk()};
 $('hdr-walk-end').onclick=()=>{stopRoute();dlg.close()};
 dlg.addEventListener('close',()=>{request?.abort();clearMini()});
 function distance(a,b){return nearbyDistance(a.lat,a.lng,b.lat,b.lng)}
 function chooseCandidates(points,scope,minutes){
  const pool=points.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&(!scope.length||scope.includes(pointSector(p)))&&p.nom&&p.adresse);
  // Start inside the selected sector(s); if possible favor a dense group near an undiscovered street.
  const novel=p=>{const r=hdrStreetForPoint(p);return r&&!visited.has(r.id_rue)};
  if(!pool.length)return [];
  const center=map?.getCenter();const anchor=center?{lat:center.lat,lng:center.lng}:pool[0];
  const starts=pool.slice().sort((a,b)=>distance(anchor,a)-distance(anchor,b)).slice(0,40);
  const target=Math.min(12,Math.max(3,Math.floor(minutes/8)));
  let start=starts[0],best=-Infinity;
  for(const p of starts){const neighbors=pool.filter(x=>distance(p,x)<650).length;const score=Math.min(neighbors,target)*90+(novel(p)?60:0)-Math.min(distance(anchor,p),3000)/30;if(score>best){best=score;start=p}}
  const out=[start],used=new Set([start.id]);let est=4;
  while(out.length<target){
   const last=out.at(-1),options=pool.filter(p=>!used.has(p.id)).map(p=>({p,d:distance(last,p)})).filter(x=>x.d>8&&x.d<Math.min(1800,minutes*25));
   options.sort((a,b)=>a.d-(novel(a.p)?80:0)-b.d+(novel(b.p)?80:0));const next=options[0];
   if(!next||est+next.d*1.35/70+4>minutes)break;
   out.push(next.p);used.add(next.p.id);est+=next.d*1.35/70+4;
  }
  return out;
 }
 async function leg(a,b,signal){
  const q=new URL('https://data.geopf.fr/navigation/itineraire');
  for(const [k,v] of Object.entries({resource:'bdtopo-osrm',profile:'pedestrian',optimization:'fastest',start:a.lng+','+a.lat,end:b.lng+','+b.lat,geometryFormat:'geojson',distanceUnit:'meter',timeUnit:'minute',getSteps:'false'}))q.searchParams.set(k,v);
  const c=new AbortController(),cancel=()=>c.abort(),timer=setTimeout(cancel,12000);
  if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});
  try{
   const r=await fetch(q,{signal:c.signal,credentials:'omit'});if(!r.ok)throw Error('IGN HTTP '+r.status);
   const d=await r.json(),geometry=d.geometry?.type==='LineString'?d.geometry:d.geometry?.geometry;
   const meters=Number(d.distance),minutes=Number(d.duration);
   if(!geometry||geometry.type!=='LineString'||!Array.isArray(geometry.coordinates)||geometry.coordinates.length<2||!geometry.coordinates.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]))||!Number.isFinite(meters)||meters<0||!Number.isFinite(minutes)||minutes<0)throw Error('Itinéraire piéton indisponible');
   return {coordinates:geometry.coordinates.map(p=>[p[1],p[0]]),meters,minutes};
  }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
 }
 async function build(minutes,scope,signal){
  const candidates=chooseCandidates(sharedPois,scope,minutes);
  if(candidates.length<2)throw Error('Pas assez de points avec une adresse dans ces secteurs. Élargis la sélection.');
  let meters=0,time=4;const stops=[candidates[0]],lines=[];
  for(const p of candidates.slice(1)){
   if(signal.aborted)throw hdrReadAbort();
   setStatus('Calcul de l’étape '+(stops.length+1)+'…');
   let l;try{l=await leg(stops.at(-1),p,signal)}catch(e){if(signal.aborted)throw e;if(stops.length<2)throw Error('Le calcul piéton IGN est indisponible. Réessaie plus tard.');break}
   const cost=l.minutes+4;
   if(time+cost>minutes)break;
   lines.push(l.coordinates);stops.push(p);time+=cost;meters+=l.meters;
  }
  if(stops.length<2)throw Error('Aucun trajet piéton dans le temps choisi. Essaie une durée supérieure.');
  return {stops,lines,meters,time,minutes,scope}
 }
 function routeLayer(target,m){
  const group=L.featureGroup().addTo(target);
  for(const line of m.lines)L.polyline(line,{color:'#14263D',weight:5,opacity:.9,interactive:false}).addTo(group);
  m.stops.forEach((p,i)=>{
   const icon=L.divIcon({className:'hdr-walk-pin',html:'<span>'+(i+1)+'</span>',iconSize:[28,28],iconAnchor:[14,14]});
   L.marker([p.lat,p.lng],{icon,interactive:false}).addTo(group);
  });return group
 }
 function renderMini(){
  if(!route||!dlg.open||!window.L)return;clearMini();
  mini=L.map(preview,{zoomControl:false,attributionControl:true,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false,preferCanvas:true});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · itinéraire IGN'}).addTo(mini);
  mini.attributionControl?.setPrefix(false);
  const group=routeLayer(mini,route);mini.fitBounds(group.getBounds(),{padding:[25,25],maxZoom:17});mini.invalidateSize();
 }
 function display(m){
  route=m;output.hidden=false;
  $('hdr-walk-title').textContent=m.scope.length===1?'À travers le '+Number(m.scope[0].slice(1))+(m.scope[0]==='S01'?'er':'e')+' arrondissement':'À travers Paris';
  $('hdr-walk-summary').textContent=Math.ceil(m.time)+' min estimées · '+(m.meters/1000).toLocaleString('fr-FR',{maximumFractionDigits:1})+' km · '+m.stops.length+' étapes';
  $('hdr-walk-list').replaceChildren();
  m.stops.forEach((p,i)=>{
   const li=document.createElement('li'),num=document.createElement('span'),text=document.createElement('div'),b=document.createElement('button'),address=document.createElement('small'),desc=document.createElement('p');
   num.className='hdr-walk-number';num.textContent=i+1;b.type='button';b.textContent=p.nom;
   b.onclick=()=>{dlg.close();showPoi(p)};address.textContent=p.adresse;
   const raw=String(p.description||p.histoire||'').trim();
   // Conserver une phrase entière, puis permettre de lire la suite mot pour mot.
   let first=raw;
   if(raw){
    try{if(typeof Intl.Segmenter==='function'){const parts=new Intl.Segmenter('fr',{granularity:'sentence'}).segment(raw);first=parts[Symbol.iterator]().next().value.segment.trim()}else first=raw.split(/(?<=[.!?])\s+(?=[A-ZÀÂÇÉÈÊËÎÏÔÙÛÜŸ«“])/)[0]}
    catch{first=raw}
    // Une coupure après une abréviation courte n'est pas une accroche.
    if(first.length<35&&first!==raw)first=raw;
   }
   desc.textContent=first||hdrPoiLabel(p.type);
   text.append(b,address,desc);
   if(first.length<raw.length){
    const rest=raw.slice(first.length).trim();
    if(rest){const details=document.createElement('details'),summary=document.createElement('summary'),extra=document.createElement('p');details.className='hdr-walk-more';summary.textContent='Lire la suite';extra.textContent=rest;details.append(summary,extra);text.append(details)}
   }li.append(num,text);$('hdr-walk-list').append(li)
  });
  setStatus('');requestAnimationFrame(renderMini);output.scrollIntoView({block:'start',behavior:'smooth'});
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const scope=selectedSectors(),minutes=Number($('hdr-walk-duration').value);if(!scope.length){setStatus('Choisis au moins un arrondissement.');return}
  try{localStorage.setItem('hdr-walk-options-v128',JSON.stringify({duration:minutes,sectors:scope}))}catch{}
  busy=true;request?.abort();const c=new AbortController();request=c;const button=$('hdr-walk-generate');button.disabled=true;setStatus('Préparation de ta balade…');
  output.hidden=true;route=null;clearMini();
  try{
   if(!sharedPois.length)await refreshHeritage();
   if(c.signal.aborted||!dlg.open)return;
   const m=await build(minutes,scope,c.signal);if(!c.signal.aborted&&dlg.open)display(m);
  }catch(e){if(!c.signal.aborted&&dlg.open)setStatus(e.message)}
  finally{busy=false;button.disabled=false;if(request===c)request=null}
 };
 $('hdr-walk-start').onclick=()=>{
  if(!route||!map)return;
  stopRoute();stopWalk();tab('carte');activeLayer=routeLayer(map,route);dlg.close();map.fitBounds(activeLayer.getBounds(),{padding:[50,50],maxZoom:17});
  $('hdr-walk-end').hidden=false;showRouteBanner();
  // Existing POI filter is enabled only on deliberate start; discoveries remain manual.
  $('filter-poi').checked=true;hdrSaveFilters();renderPois();
 };
})();
