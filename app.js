const $=id=>document.getElementById(id);let rues=[],byId=new Map(),map,layer,boundsLayer,selected,limit=100,geo,arr;let highlighted=null,positionMarker=null,positionCircle=null,placingPoi=false,poiPosition=null,poiMarkers=[],pois=[];try{pois=JSON.parse(localStorage.getItem("hdr-pois-v1")||"[]");if(!Array.isArray(pois))pois=[]}catch(e){pois=[]}let visited=new Set();try{visited=new Set(JSON.parse(localStorage.getItem('hdr-visited')||'[]'))}catch(e){}let favorites=new Set(hdrRead("hdr-favorites-v1",[])), favoriteMode=false, discoveryArmed=false;function saveFavorites(){localStorage.setItem("hdr-favorites-v1",JSON.stringify([...favorites]));render();updateVisitLabel()}
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();function save(){try{localStorage.setItem('hdr-visited',JSON.stringify([...visited]))}catch(e){alert('Sauvegarde locale indisponible. Exporte ta progression.')}if(layer){layer.eachLayer(l=>{const next=style(l.feature);l.setStyle(next);l.options.interactive=next.interactive})};render();stats()}
function style(f){const id=f.properties.id_rue,z=map?.getZoom()||12,sector=$('mapsector').value,inSector=!sector||(byId.get(id)?.secteurs||f.properties.secteurs||[]).includes(sector),focus=id===highlighted,seen=visited.has(id),match=inSector&&(focus||$(seen?'filter-seen':'filter-unseen').checked);return {color:focus?'#D47B35':seen?'#40966B':'#829BB5',weight:focus?6:z>=17?(seen?5:3.5):z>=15?(seen?4:3):1,opacity:match?(focus?1:z>=15?(seen?.95:.76):(seen?.55:.12)):0,interactive:inSector&&z>=15&&!placingPoi&&!window.hdrDrawingLayer&&(match||!seen)};}
function refreshMap(){if(layer){layer.eachLayer(l=>{const next=style(l.feature);l.setStyle(next);l.options.interactive=next.interactive})};$('maphint').textContent=placingPoi?'Touche la carte pour placer le point.':(map?.getZoom()||0)>=15?'Touche une rue pour ouvrir sa fiche.':'Zoome pour sélectionner les rues.'}
function tab(t){if(window.hdrDrawingLayer&&t!=='carte'){if(!confirm('Abandonner le tracé personnel non enregistré ?'))return;hdrStopDrawing()}document.body.classList.toggle("map-screen",t==="carte");for(const s of document.querySelectorAll('main section'))s.hidden=s.id!==t;for(const b of document.querySelectorAll('nav button'))b.classList.toggle('active',b.dataset.tab===t);if(t==='stats')stats();if(t==='infos'&&typeof renderInfos==='function')renderInfos();else if(typeof hdrReview!=='undefined'&&hdrReview){hdrReview=false;hdrCurrentStory=null;}if(t==='index'&&typeof refreshPointIndex==='function'&&!$('point-index').hidden)refreshPointIndex();if(t==='carte'&&map)requestAnimationFrame(()=>map.invalidateSize())}
const normalizedNames=new WeakMap();function filter(q,s){const query=norm(q);return rues.filter(r=>{if(s&&!r.secteurs.includes(s))return false;if(!normalizedNames.has(r))normalizedNames.set(r,norm(r.nom));return normalizedNames.get(r).includes(query)})}function row(r,fn){const b=document.createElement('button');b.textContent=(visited.has(r.id_rue)?'✓ ':'')+r.nom+(r.secteurs.length?' · '+r.secteurs.map(s=>Number(s.slice(1))+'e').join(', '):'');b.onclick=()=>fn(r);return b}
function render(){const a=filter($('search').value,$('sector').value).filter(r=>!favoriteMode||favorites.has(r.id_rue));$('count').textContent=a.length+' entrées';$('list').replaceChildren(...a.slice(0,limit).map(r=>row(r,hdrOpenStreet)));$('more').hidden=a.length<=limit}
const API_URL='https://script.google.com/macros/s/AKfycbzhRaklj3YnL01LChtRmyB3PyoZvQmsz1FPxHObFQUKjbSG82zZNM27qdiJvS5EjkheTQ/exec';
let ficheRequest=0;
function field(parent,label,value){if(value==null||!String(value).trim())return;const section=document.createElement('div');section.className='fiche-field';const h=document.createElement('h3');h.textContent=label;const p=document.createElement('p');p.textContent=Array.isArray(value)?value.join(' · '):value;section.append(h,p);parent.append(section)}
// Street opening must not override window.open or depend on a secondary module.
function hdrOpenStreet(r){
 if(!r||!r.id_rue)return false;
 const sheet=$('fiche');selected=r;
 const sectors=Array.isArray(r.secteurs)?r.secteurs:[];
 $('name').textContent=r.nom||'Rue';$('details').textContent=sectors.map(s=>Number(String(s).slice(1))+'e arrondissement').join(' · ')||'Secteur à préciser';
 $('visited').checked=favorites.has(r.id_rue);discoveryArmed=true;$('locate').disabled=!r.cartographie||!map;
 try{resetStreetSheet()}catch(e){console.warn('Préparation de la fiche',e);sheet.classList.remove('expanded');$('sheet-body').hidden=true;sheet.scrollTop=0;}
 // The native dialog is opened directly in the original click/tap handler,
 // before any network request, draft lookup or photo initialization.
 if(!sheet.open){
  try{sheet.showModal()}catch(e){
   console.warn('Ouverture modale de la fiche',e);
   try{sheet.show();sheet.classList.add('hdr-fiche-fallback')}catch(err){console.error('Ouverture de la fiche',err);alert('Impossible d’ouvrir la fiche de rue. Réessaie après avoir actualisé l’application.');return false}
  }
 }
 try{if(typeof hdrResetStreetGallery==='function')hdrResetStreetGallery()}catch(e){console.warn('Galerie de la rue',e)}
 try{if(typeof hdrUpdateDraftBadge==='function')hdrUpdateDraftBadge(r)}catch(e){console.warn('Brouillon de la rue',e)}
 Promise.resolve(loadFiche(r)).catch(e=>{console.warn('Chargement de la fiche',e);if(selected?.id_rue===r.id_rue&&sheet.open)$('history').textContent='Impossible de charger la fiche historique. Ferme la fiche puis réessaie.'});
 return true;
}
let hdrFicheAbort=null;
function hdrPaintFiche(r,data,fresh){
 const root=$('history'),facts=$('sheet-facts'),sources=$('street-text-sources');
 root.replaceChildren();facts.replaceChildren();sources.replaceChildren();
 const f=data.rue;if(!f||f.id_rue!==r.id_rue)throw Error('Réponse inattendue');if(fresh&&Object.hasOwn(f,'secteurs')){const previous=r.secteurs.join(',');hdrApplySectors(r.id_rue,f.secteurs);if(previous!==r.secteurs.join(',')){refreshMap();render();stats()}}if(![f.origine_nom,f.histoire,f.anecdotes,f.anciens_noms].some(v=>String(v||'').trim())){const note=document.createElement('p');note.className='history-empty';note.textContent='Le contenu historique de cette rue reste à documenter. Tu peux contribuer à sa fiche.';root.append(note)}field(root,'Origine du nom',f.origine_nom);field(root,'Histoire',f.histoire);field(root,'Autres noms',f.anciens_noms);field(root,'Anecdotes',f.anecdotes);hdrQuartierTags(facts,f.quartiers,r.secteurs);hdrFactCards(facts,f);field(facts,'Début de la voie',hdrAddressOrder(f.debut_voie));field(facts,'Fin de la voie',hdrAddressOrder(f.fin_voie));if(f.source){const p=document.createElement('p');p.textContent=f.source;sources.append(p)}if(f.url_source){try{const u=new URL(f.url_source);if(['https:','http:'].includes(u.protocol)){const a=document.createElement('a');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Consulter la source officielle';sources.append(a)}}catch(e){}}hdrUpdateStreetSources();
 const modified=f.date_modification||'',author=f.dernier_auteur||'';
 $('fiche-meta').textContent=author&&modified?'Dernière modification par '+author+' · '+modified.split(' ')[0]:'';
}
async function loadFiche(r,force=false){
 hdrFicheAbort?.abort();const controller=new AbortController();hdrFicheAbort=controller;
 const request=++ficheRequest,root=$('history'),facts=$('sheet-facts'),sources=$('street-text-sources'),params={id:r.id_rue};
 const current=()=>request===ficheRequest&&selected?.id_rue===r.id_rue&&$('fiche').open&&!controller.signal.aborted;
 facts.replaceChildren();sources.replaceChildren();$('street-sources').open=false;hdrUpdateStreetSources();$('fiche-meta').textContent='';
 const cache=force?null:hdrReadPeek('rue',params);let displayed=false;
 if(cache?.data?.rue?.id_rue===r.id_rue){hdrPaintFiche(r,cache.data,false);displayed=true;if(Date.now()-cache.at<90000)return}
 else root.textContent='Chargement de la fiche…';
 try{
  const time=performance.now();const data=await hdrPublicRead('rue',params,{signal:controller.signal,force:true});if(!current())return;
  if(data.rue?.id_rue!==r.id_rue)throw Error('Réponse inattendue');
  if(!displayed||JSON.stringify(cache.data)!==JSON.stringify(data))hdrPaintFiche(r,data,true);
  console.debug('HDR fiche : '+Math.round(performance.now()-time)+' ms');
 }catch(e){
  if(!current())return;
  if(!displayed)root.textContent=e.message==='Fiche indisponible'?'Fiche historique non disponible pour le moment.':'Impossible de charger la fiche historique.';
  const note=document.createElement('p');note.className='hdr-cache-note';note.textContent=displayed?'Copie enregistrée sur cet appareil · actualisation indisponible.':'Vérifie ta connexion.';
  const retry=document.createElement('button');retry.type='button';retry.textContent='Réessayer';retry.onclick=()=>loadFiche(r);root.append(note,retry)
 }
}

function locate(r){if(!map||!layer)return;clearAddressMarker();tab('carte');if($('mapsector').value&&!r.secteurs.includes($('mapsector').value))$('mapsector').value='';highlighted=r.id_rue;refreshMap();const b=L.latLngBounds([]);layer.eachLayer(f=>{if(f.feature.properties.id_rue===r.id_rue)b.extend(f.getBounds())});if(b.isValid()){map.invalidateSize();map.fitBounds(b,{padding:[50,50],maxZoom:18});if(map.getZoom()<15)map.setZoom(15)}}
function hdrUpdateStreetSources(){const el=$('street-sources');el.hidden=!$('street-text-sources').childElementCount&&!$('street-photo-sources').childElementCount;}
// V1.12.9.1 — rattrapage en lecture seule, dédoublonné avec la progression locale.
let hdrAnecdoteSync={key:'',pending:false,last:0,ok:false};
function hdrResetAnecdoteSync(){hdrAnecdoteSync={key:'',pending:false,last:0,ok:false};}
function hdrAnecdoteSyncStatus(message){const el=$('anecdote-sync-status');if(el){el.textContent=message;el.hidden=!message;}}
function hdrAnecdoteCreditKey(key){
 if(typeof key!=='string')return false;
 if(key.startsWith('street:'))return byId.has(key.slice(7));
 if(!key.startsWith('story:'))return false;
 try{const x=JSON.parse(key.slice(6));return Array.isArray(x)&&x.length===2&&x[0]==='hdr-v120'&&typeof x[1]==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x[1])}catch(e){return false}
}
async function hdrSyncAnecdotes(){
 if(!rues.length||!hdrValidProfile(hdrProfile))return;
 const key=JSON.stringify([hdrProfile.id,hdrProfile.name]);
 if(hdrAnecdoteSync.key!==key){hdrResetAnecdoteSync();hdrAnecdoteSync.key=key;hdrAnecdoteSyncStatus('')}
 const state=hdrAnecdoteSync;
 if(state.pending||Date.now()-state.last<(state.ok?900000:60000))return;
 state.pending=true;state.last=Date.now();
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 const current=()=>state===hdrAnecdoteSync&&JSON.stringify([hdrProfile?.id,hdrProfile?.name])===key;
 try{
  const url=new URL(API_URL);url.searchParams.set('action','anecdotes_v124');url.searchParams.set('ville','PARIS');url.searchParams.set('nom',hdrProfile.name);url.searchParams.set('profil',hdrProfile.id);
  const res=await fetch(url,{signal:controller.signal,cache:'no-store'}),d=await res.json();
  if(!res.ok||!d.success||d.schema!==124||!Array.isArray(d.credits))throw Error('Historique indisponible');
  if(!current())return;
  let added=0,estimated=0;
  for(const item of d.credits){
   if(!item||!['journal','dernier_auteur','histoire'].includes(item.method)||!hdrAnecdoteCreditKey(item.key))continue;
   if(item.method==='dernier_auteur')estimated++;
   if(!hdrPersonalAnecdotes.has(item.key)){hdrPersonalAnecdotes.add(item.key);added++}
  }
  state.ok=true;state.last=Date.now();
  hdrAnecdoteSyncStatus(estimated?estimated+' par dernier auteur (estim.)':'');
  if(added){hdrStore();stats()}
 }catch(e){if(current()){state.ok=false;state.last=Date.now();hdrAnecdoteSyncStatus('Historique indisponible');console.warn('Rattrapage des anecdotes',e)}}
 finally{clearTimeout(timer);state.pending=false}
}
function stats(){renderDashboard(rues,visited,pois,geo);if(!$('stats').hidden)hdrSyncAnecdotes()}
window.initHDRMap=function(){try{map=L.map('map',{preferCanvas:true,zoomControl:false}).setView([48.8566,2.3522],12);const streetPane=map.createPane('hdr-streets');streetPane.style.zIndex='410';const gpsPane=map.createPane('hdr-gps');gpsPane.style.zIndex='420';gpsPane.style.pointerEvents='none';const zoomControl=L.control.zoom({position:'topleft'});const desktop=window.matchMedia('(min-width:1000px)');const syncZoom=()=>{if(desktop.matches){if(!zoomControl._map)zoomControl.addTo(map)}else if(zoomControl._map)zoomControl.remove()};syncZoom();if(desktop.addEventListener)desktop.addEventListener('change',syncZoom);else desktop.addListener(syncZoom);hdrMapAppearance();L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);boundsLayer=L.geoJSON(arr,{interactive:false,style:{fill:false,color:'#14263D',opacity:.38,weight:1.4,dashArray:'5 5'}});if($('filter-sector').checked)boundsLayer.addTo(map);layer=L.geoJSON(geo,{pane:'hdr-streets',renderer:L.canvas({pane:'hdr-streets',tolerance:8}),style,onEachFeature:(f,l)=>l.on('click',e=>{if(placingPoi||window.hdrDrawingLayer)return;const r=byId.get(f.properties.id_rue);if(r&&style(f).interactive){L.DomEvent.stopPropagation(e.originalEvent);hdrOpenStreet(r)}})}).addTo(map);map.attributionControl.addAttribution('Ville de Paris – Paris Open Data · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>');map.on('zoomend',()=>{refreshMap();renderPois()});map.on('click',e=>{if(placingPoi){placingPoi=false;refreshMap();poiPosition={lat:e.latlng.lat,lng:e.latlng.lng};showPoi(null,true)}});$('add-poi').disabled=false;renderPois();refreshMap();if(typeof hdrInitCustomLayers==='function')hdrInitCustomLayers();$('mapstatus').textContent=''}catch(e){$('mapstatus').textContent='Carte indisponible : '+e.message}};
for(const id of ['sector','mapsector']){const el=$(id);el.add(new Option('Tous les secteurs',''));for(let i=1;i<=20;i++)el.add(new Option(i+'e arrondissement','S'+String(i).padStart(2,'0')))}for(const b of document.querySelectorAll('nav button'))b.onclick=()=>tab(b.dataset.tab);$('search').oninput=$('sector').onchange=()=>{limit=100;render()};$('more').onclick=()=>{limit+=100;render()};$('mapsector').onchange=()=>{highlighted=null;refreshMap();suggest()};let searchSeq=0,searchTimer;function suggest(){syncSearchClear();const q=$('mapsearch').value.trim(),seq=++searchSeq;clearTimeout(searchTimer);if(!q){clearAddressMarker();highlighted=null;refreshMap();$('suggestions').replaceChildren();$('mapstatus').textContent='';return}const numbered=/^\d/.test(q);$('suggestions').replaceChildren(...(q&&!numbered?filter(q,$('mapsector').value).filter(r=>r.cartographie).slice(0,8).map(r=>row(r,x=>{$('suggestions').replaceChildren();$('mapsearch').value=x.nom;syncSearchClear();locate(x)})):[]));if(numbered&&q.length>=5)searchTimer=setTimeout(()=>addressSuggestions(q,seq),350)}
async function addressLookup(q){const u=new URL('https://data.geopf.fr/geocodage/search');u.searchParams.set('q',q+' Paris');u.searchParams.set('limit','8');u.searchParams.set('index','address');const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Recherche indisponible');const d=await r.json();return (d.features||[]).filter(f=>/^75/.test(String(f.properties.citycode||''))&&f.geometry?.type==='Point'&&(!/^\d/.test(q)||f.properties.type==='housenumber'))}
async function addressSuggestions(q,seq){try{const results=await addressLookup(q);if(seq!==searchSeq)return;$('suggestions').replaceChildren(...results.map(f=>{const b=document.createElement('button');b.textContent=f.properties.label;b.onclick=()=>selectAddress(f);return b}));$('mapstatus').textContent=results.length?'':'Aucune adresse précise trouvée.'}catch(e){if(seq===searchSeq)$('mapstatus').textContent='Recherche d’adresse indisponible.'}}
let addressMarker;function clearAddressMarker(){if(addressMarker){addressMarker.remove();addressMarker=null}}function selectAddress(f){if(!map)return;searchSeq++;$('suggestions').replaceChildren();$('mapsearch').value=f.properties.label;syncSearchClear();const [lng,lat]=f.geometry.coordinates;const street=f.properties.street||f.properties.name||'';const r=rues.find(x=>norm(x.nom)===norm(street)&&x.cartographie);highlighted=r?.id_rue||null;if(r&&$('mapsector').value&&!r.secteurs.includes($('mapsector').value))$('mapsector').value='';if(!addressMarker)addressMarker=L.marker([lat,lng]).addTo(map);addressMarker.setLatLng([lat,lng]);map.setView([lat,lng],18);refreshMap();$('mapstatus').textContent=''}
function syncSearchClear(){$('mapsearch-clear').hidden=!$('mapsearch').value;}
$('mapsearch-clear').onclick=()=>{$('mapsearch').value='';suggest();};$('mapsearch').oninput=suggest;$('mapsearch').addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();const q=$('mapsearch').value.trim();if(/^\d/.test(q)){clearTimeout(searchTimer);addressSuggestions(q,++searchSeq);return}const r=filter(q,$('mapsector').value).find(r=>r.cartographie);if(r&&q){$('suggestions').replaceChildren();$('mapsearch').value=r.nom;syncSearchClear();locate(r)}});$('fiche').addEventListener('close',()=>{ficheRequest++;hdrFicheAbort?.abort();if(typeof hdrCancelGallery==='function')hdrCancelGallery();$('fiche').classList.remove('hdr-fiche-fallback')});$('close').onclick=()=>$('fiche').close();$('visited').onchange=()=>{if(!selected)return;if($('visited').checked)favorites.add(selected.id_rue);else favorites.delete(selected.id_rue);saveFavorites()};$('locate').onclick=()=>{$('fiche').close();locate(selected)};$('export').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({version:8,successes:hdrSuccesses,contributionAwards:hdrContributionAwards,personalPoints:[...hdrPersonalPoints],personalPhotos:[...hdrPersonalPhotos],personalAnecdotes:[...hdrPersonalAnecdotes],awards:hdrAwards,favorites:[...favorites],readStories:[...hdrReadStories],profile:hdrProfile,visited:[...visited],edited:[...hdrEdited],highest:hdrHighest})],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='hdr-progression.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};$('import').onchange=async e=>{try{if(!e.target.files[0])return;const d=JSON.parse(await e.target.files[0].text());if(!Array.isArray(d.visited)||!d.visited.every(x=>typeof x==='string')||(d.profile!=null&&!hdrValidProfile(d.profile))||(d.edited!=null&&(!Array.isArray(d.edited)||!d.edited.every(x=>typeof x==='string'))))throw Error();const different=d.profile&&hdrProfile&&d.profile.id!==hdrProfile.id;const msg=different?`Cette sauvegarde appartient au profil ${d.profile.name}. Remplacer le profil ${hdrProfile.name} et sa progression ? Les points et photos locaux ne seront pas transférés.`:d.profile?`Importer la progression de ${d.profile.name} ? Elle remplacera les rues et statistiques sauvegardées actuelles.`:'Ancienne sauvegarde sans prénom : remplacer la progression actuelle en conservant ton profil ?';if(confirm(msg)){if(d.profile)hdrSetProfile(d.profile);visited=new Set(d.visited);favorites=new Set(Array.isArray(d.favorites)?d.favorites.filter(x=>typeof x==='string'):[]);localStorage.setItem("hdr-favorites-v1",JSON.stringify([...favorites]));hdrRestoreRead(d.readStories);restoreDashboard({...d,edited:d.edited||[],highest:Number.isInteger(d.highest)?d.highest:-1});save()}}catch(err){alert('Import impossible : fichier invalide ou stockage indisponible.')}finally{e.target.value=''}};tab('carte');
async function load(p){const r=await fetch(p);if(!r.ok)throw Error(p+' : '+r.status);return r.json()}(async()=>{try{[rues,geo,arr]=await Promise.all(['data/index-rues.json','data/rues.geojson','data/arrondissements.geojson'].map(load));byId=new Map(rues.map(r=>[r.id_rue,r]));render();stats();hdrSyncSectors();if(!window.L){$('mapstatus').textContent='Impossible de charger Leaflet.';return}initHDRMap();if(!$('infos').hidden&&typeof renderInfos==='function')renderInfos()}catch(e){$('mapstatus').textContent='Erreur de chargement des données : '+e.message;$('count').textContent=e.message}})();

function hdrGpsError(e){const code=e?.code;return ({1:'GPS (1) : autorisation refusée. Vérifie les réglages de localisation du site et de Safari.',2:'GPS (2) : position indisponible sur cet appareil.',3:'GPS (3) : délai de localisation dépassé.'})[code]||'GPS : '+(e?.message||'service indisponible.');}
let hdrGpsRequest=0;
$('geolocate').onclick=async()=>{if(!map)return;const req=++hdrGpsRequest;$('mapstatus').textContent='Recherche de ta position…';try{const p=await gpsOnce();if(req!==hdrGpsRequest)return;showWalkPosition(p,false);map.setView([p.coords.latitude,p.coords.longitude],17);$('mapstatus').textContent='';}catch(e){if(req===hdrGpsRequest)$('mapstatus').textContent=hdrGpsError(e);}};
let poiDraft=false;
$('add-poi').onclick=()=>{if(placingPoi){placingPoi=false;poiDraft=false;refreshMap();$('add-poi').textContent='＋ Point d’intérêt';return}poiPosition=null;showPoi(null)};
function safePhoto(v){if(!v)return '';try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch(e){return ''}}
const hdrPoiCategories=Object.freeze({info:'À découvrir',photo:'Photos d’antan',vestige:'Vestiges et histoire',disparu:'Bâtis disparus'});
function hdrPoiType(type){return Object.prototype.hasOwnProperty.call(hdrPoiCategories,type)?type:'info'}
function hdrPoiLabel(type){return hdrPoiCategories[hdrPoiType(type)]}
function hdrPoiGlyph(type){
 const kind=hdrPoiType(type);
 const glyphs={
  info:'<path d="M15.5 8.5Q18 7 20.5 8.5L19.6 21H16.4Z" fill="#f3d9a1" stroke="#f9e8bb" stroke-width="1.25" stroke-linejoin="round"/><circle cx="18" cy="26.2" r="2.4" fill="#f3d9a1" stroke="#f9e8bb" stroke-width="1.1"/>',
  photo:'<path d="M7.5 12h5l2-3h8l2 3h4.5v15H7.5z" fill="#16293e" stroke="#f8edcf" stroke-width="1.3"/><circle cx="18" cy="19.5" r="5.3" fill="#87a0b7" stroke="#f8edcf" stroke-width="1.5"/><circle cx="18" cy="19.5" r="2.7" fill="#14263d"/><path d="M25 14h2" stroke="#f8edcf" stroke-width="1.4"/>',
  vestige:'<path d="M7 14l11-6 11 6H7zm2 12h18v2H9zM11 16v9m7-9v9m7-9v9" fill="#f3d9a1" stroke="#f9e8bb" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 30h20" stroke="#f9e8bb" stroke-width="1.2"/>',
  disparu:'<path d="M7.5 28V12l4-3 3.2 4 4.3-2.2 3.6 5.2 3.7-2.5 2.2 4.5v10H22v-6a4 4 0 0 0-8 0v6z" fill="#e9d8bd" stroke="#fff0d6" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 17h8m7 4h5M8 23h6m-2-7v6m12-5v4" stroke="#805367" stroke-width="1.1" stroke-linecap="round"/><path d="M6.5 29.5h23" stroke="#f9e8d0" stroke-width="1.3" stroke-linecap="round"/>'
 };
 return '<span class="hdr-poi-emblem hdr-poi-emblem-'+kind+'" aria-hidden="true"><svg viewBox="0 0 36 36">'+glyphs[kind]+'</svg></span>';
}
function poiIcon(type){return L.divIcon({className:'hdr-poi-round',html:hdrPoiGlyph(type),iconSize:[32,32],iconAnchor:[16,16]})}
function hdrGroups(points,distance,pixelDistance){const groups=[];for(const p of points){const g=groups.find(g=>g.every(q=>distance(p,q)<=400&&pixelDistance(p,q)<=36));if(g)g.push(p);else groups.push([p])}return groups}
function renderPois(){if(!map)return;poiMarkers.forEach(m=>m.remove());poiMarkers=[];if(window.hdrDrawingLayer)return;const points=pois.filter(p=>$('filter-poi').checked&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)).sort((a,b)=>a.lat-b.lat||a.lng-b.lng);const ll=p=>L.latLng(p.lat,p.lng);const groups=placingPoi?points.map(p=>[p]):hdrGroups(points,(a,b)=>map.distance(ll(a),ll(b)),(a,b)=>map.project(ll(a)).distanceTo(map.project(ll(b))));for(const g of groups){if(g.length===1){const p=g[0],m=L.marker(ll(p),{title:p.nom,icon:poiIcon(p.type)}).addTo(map);m.on('click',e=>{if(!placingPoi)showPoi(p);else{placingPoi=false;refreshMap();poiPosition={lat:e.latlng.lat,lng:e.latlng.lng};showPoi(null,true)}});poiMarkers.push(m);continue}const center=[g.reduce((n,p)=>n+p.lat,0)/g.length,g.reduce((n,p)=>n+p.lng,0)/g.length];const m=L.marker(center,{title:g.length+' points',icon:L.divIcon({className:'hdr-poi-cluster',html:`<span class="hdr-cluster-count">${g.length}</span>`,iconSize:[44,44],iconAnchor:[22,22]})}).addTo(map);m.on('click',()=>{if(map.getZoom()<map.getMaxZoom()){map.setView(center,Math.min(map.getMaxZoom(),map.getZoom()+2));return}const root=document.createElement('div');for(const p of g){const b=document.createElement('button');b.textContent=p.nom;b.style.display='block';b.onclick=()=>{map.closePopup();showPoi(p)};root.append(b)}m.bindPopup(root).openPopup()});poiMarkers.push(m)}}
function photoDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('hdr-photos',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function photoOp(mode,fn){const db=await photoDB();try{return await new Promise((resolve,reject)=>{const t=db.transaction('photos',mode),r=fn(t.objectStore('photos'));t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}finally{db.close()}}
async function compressPhoto(file){if(!file)return null;if(file.size>35*1024*1024)throw Error('Photo trop volumineuse (35 Mo maximum).');const u=URL.createObjectURL(file);try{const img=new Image();img.src=u;await img.decode();const scale=Math.min(1,1600/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Photo illisible')),'image/jpeg',.82))}finally{URL.revokeObjectURL(u)}}
let photoUrls=[],poiView=0;function clearPhotoUrls(){photoUrls.forEach(u=>URL.revokeObjectURL(u));photoUrls=[]}
function updatePoiPosition(){const status=$('poi-position');status.textContent=poiPosition?'Position définie : '+poiPosition.lat.toFixed(5)+', '+poiPosition.lng.toFixed(5):'Saisis puis valide une adresse.';status.classList.toggle('hdr-poi-position-ready',!!poiPosition)}
function hdrPoiFitDescription(){const t=$('poi-form').querySelector('textarea[name="description"]');if(!t||!$('poi-dialog').open||$('poi-form').hidden)return;t.style.height='auto';t.style.height=Math.max(92,Math.min(t.scrollHeight+2,300))+'px'}
$('poi-form').querySelector('textarea[name="description"]').addEventListener('input',hdrPoiFitDescription);
async function showPoi(p,resume=false){
 const view=++poiView;clearPhotoUrls();$('add-poi').textContent='＋ Point d’intérêt';const root=$('poi-content');root.replaceChildren();$('poi-form').hidden=!!p;$('poi-title').textContent=p?p.nom:'Nouveau point d’intérêt';
 if(!p){
  if(!resume){$('poi-form').reset();if(typeof hdrPoiResetPhotos==='function')hdrPoiResetPhotos();$('poi-address-results').replaceChildren();$('poi-save-status').textContent='';poiPosition=null}
  updatePoiPosition();if(!$('poi-dialog').open)$('poi-dialog').showModal();$('poi-dialog').scrollTop=0;requestAnimationFrame(hdrPoiFitDescription);return;
 }
 // Les anciens points non publiés gardent le stockage et la suppression locaux.
 const card=document.createElement('div');card.className='hdr-poi-details hdr-poi-reading-card';
 const type=document.createElement('span');type.className='hdr-poi-kind';type.dataset.kind=hdrPoiType(p.type);type.textContent=hdrPoiLabel(p.type);
 const images=document.createElement('div');images.className='hdr-poi-gallery hdr-poi-reading-images';images.hidden=true;card.append(type,images);
 if(p.adresse){const address=document.createElement('p');address.className='hdr-poi-address';address.textContent=p.adresse;card.append(address)}
 field(card,'Description',p.description);root.append(card);
 const actions=document.createElement('div');actions.className='heritage-actions';const del=document.createElement('button');del.type='button';del.className='hdr-heritage-delete';del.textContent='Supprimer ce point local';del.onclick=async()=>{if(!confirm('Supprimer ce point ?'))return;try{const next=pois.filter(x=>x.id!==p.id);localStorage.setItem('hdr-pois-v1',JSON.stringify(next));pois=next;renderPois();stats();$('poi-dialog').close();for(const k of Object.values(p.photos||{}))await photoOp('readwrite',s=>s.delete(k))}catch(e){alert('Stockage indisponible')}};actions.append(del);root.append(actions);
 const sources=document.createElement('details');sources.className='hdr-reference-disclosure hdr-poi-references';
 const summary=document.createElement('summary');summary.textContent='Sources et références';const note=document.createElement('p');note.textContent='Ancien point conservé sur cet appareil. Source documentaire non renseignée.';sources.append(summary,note);root.append(sources);
 if(!$('poi-dialog').open)$('poi-dialog').showModal();$('poi-dialog').scrollTop=0;
 for(const [k,l] of [['ancienne','Autrefois'],['actuelle','Aujourd’hui']]){
  let url=safePhoto(p[k]);try{if(p.photos?.[k]){const b=await photoOp('readonly',s=>s.get(p.photos[k]));if(view!==poiView)return;if(b){url=URL.createObjectURL(b);photoUrls.push(url)}}}catch(e){}
  if(view!==poiView||!url)continue;
  const figure=document.createElement('figure'),img=document.createElement('img');img.src=url;img.alt=p.type==='photo'?l:'Photographie ou illustration';img.loading='lazy';img.referrerPolicy='no-referrer';figure.append(img);
  if(p.type==='photo'){const caption=document.createElement('figcaption');caption.className='hdr-poi-period';caption.textContent=l;figure.append(caption)}
  images.append(figure);images.hidden=false;
 }
}

$('poi-close-top').onclick=()=>$('poi-dialog').close();$('poi-close').onclick=()=>$('poi-dialog').close();$('poi-dialog').addEventListener('close',()=>{poiView++;clearPhotoUrls()});
$('poi-address').oninput=()=>{poiPosition=null;$('poi-address-results').replaceChildren();updatePoiPosition()};$('poi-geocode').onclick=async()=>{const q=$('poi-address').value.trim();if(!q)return;const b=$('poi-geocode');b.disabled=true;try{const results=await addressLookup(q);if(!$('poi-dialog').open||$('poi-address').value.trim()!==q)return;const root=$('poi-address-results');root.replaceChildren();const choose=f=>{const [lng,lat]=f.geometry.coordinates;poiPosition={lat,lng};$('poi-address').value=f.properties.label;root.replaceChildren();updatePoiPosition();map?.setView([lat,lng],18)};if(results.length===1){choose(results[0]);return}for(const f of results){const btn=document.createElement('button');btn.type='button';btn.textContent=f.properties.label;btn.onclick=()=>{const [lng,lat]=f.geometry.coordinates;poiPosition={lat,lng};$('poi-address').value=f.properties.label;root.replaceChildren();updatePoiPosition();map.setView([poiPosition.lat,poiPosition.lng],18)};root.append(btn)}if(!results.length)$('poi-position').textContent='Adresse introuvable. Vérifie le numéro et le nom de rue.'}catch(e){$('poi-position').textContent='Recherche indisponible.'}finally{b.disabled=false}};
$('poi-form').onsubmit=e=>{e.preventDefault();$('poi-save-status').textContent='Le service de publication est indisponible. Réessaie après avoir actualisé l’application.'};

function updateVisitLabel(){ $('visit-label').textContent=$('visited').checked?'Retirer des favoris':'Mettre en favoris';const seen=!!selected&&visited.has(selected.id_rue);$('discovery-state').textContent=seen?'✓ Rue découverte':'Fais défiler la fiche pour découvrir la rue';$('undo-discovery').hidden=!seen; }
function sheetPanel(name){$('sheet-history').hidden=false;$('sheet-photos').hidden=false;if(name==='photos'&&typeof hdrLoadStreetGallery==='function')hdrLoadStreetGallery();}
function expandStreetSheet(expanded){$('fiche').classList.toggle('expanded',expanded);$('sheet-body').hidden=!expanded;$('sheet-more').hidden=false;$('sheet-more').innerHTML=(expanded?'Réduire la fiche':'Découvrir son histoire')+' <span class="sheet-arrow" aria-hidden="true"></span>';$('sheet-more').setAttribute('aria-expanded',String(expanded));$('sheet-expand').setAttribute('aria-expanded',String(expanded));$('sheet-expand').setAttribute('aria-label',expanded?'Réduire la fiche':'Agrandir la fiche');if(!expanded)$('fiche').scrollTop=0;else if(typeof hdrScheduleGallery==='function')hdrScheduleGallery();else if(typeof hdrLoadStreetGallery==='function')hdrLoadStreetGallery();}
function resetStreetSheet(){sheetPanel('history');expandStreetSheet(false);updateVisitLabel();}
$('sheet-more').onclick=()=>expandStreetSheet($('sheet-body').hidden);$('sheet-expand').onclick=()=>expandStreetSheet($('sheet-body').hidden);for(const b of document.querySelectorAll('[data-sheet]'))b.onclick=()=>sheetPanel(b.dataset.sheet);$('header-profile').onclick=()=>tab('stats');

// Mode balade : aucune validation automatique, aucune trace enregistrée.
let walkWatch=null,walkGeneration=0;
async function gpsOnce(){if(!window.isSecureContext)throw Error('connexion HTTPS requise');if(!navigator.geolocation)throw Error('service indisponible');const get=(high,timeout,age)=>new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:high,timeout,maximumAge:age}));try{return await get(false,15000,30000)}catch(e){if(e.code===1)throw e;return await get(true,30000,0)}}
function showWalkPosition(p,center){if(!map)return;const pos=[p.coords.latitude,p.coords.longitude];if(!positionMarker)positionMarker=L.circleMarker(pos,{pane:'hdr-gps',radius:7,color:'#fff',weight:2,fillColor:'#4285F4',fillOpacity:1,interactive:false}).addTo(map);positionMarker.setLatLng(pos);if(!positionCircle)positionCircle=L.circle(pos,{color:'#4285F4',opacity:.3,weight:1,fillOpacity:.12,interactive:false}).addTo(map);positionCircle.setLatLng(pos).setRadius(p.coords.accuracy);if(center&&(map.getZoom()<17||map.distance(map.getCenter(),pos)>8))map.setView(pos,Math.max(17,map.getZoom()),{animate:false});}
function stopWalk(){walkGeneration++;if(walkWatch!==null)navigator.geolocation.clearWatch(walkWatch);walkWatch=null;$('walk-toggle').setAttribute('aria-pressed','false');$('walk-toggle').textContent='◎ Balade';}
function hdrToggleGpsWalk(){if(walkWatch!==null){stopWalk();return}if(!map||!navigator.geolocation){$('mapstatus').textContent='Carte ou GPS indisponible.';return}const gen=++walkGeneration;$('walk-toggle').setAttribute('aria-pressed','true');$('walk-toggle').textContent='■ Arrêter';$('mapstatus').textContent='Recherche GPS…';walkWatch=navigator.geolocation.watchPosition(p=>{if(gen!==walkGeneration)return;showWalkPosition(p,true);$('mapstatus').textContent=''},e=>{if(gen!==walkGeneration)return;stopWalk();$('mapstatus').textContent=hdrGpsError(e)},{enableHighAccuracy:true,timeout:20000,maximumAge:5000});}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopWalk()});window.addEventListener('pagehide',stopWalk);document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.tab!=='carte')stopWalk()}));
function nearbyDistance(lat,lng,a,b){const rad=Math.PI/180;const h=Math.sin((a-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(a*rad)*Math.sin((b-lng)*rad/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))}
let nearbyRequest=0;
$('nearby-open').onclick=async()=>{if(!map)return;const d=$('nearby-dialog');const request=++nearbyRequest;d.showModal();$('nearby-list').replaceChildren();$('nearby-status').textContent='Recherche de ta position…';const active=()=>d.open&&request===nearbyRequest;let p;try{p=await gpsOnce()}catch(e){if(active())$('nearby-status').textContent=hdrGpsError(e);return}if(!active())return;const {latitude:lat,longitude:lng,accuracy}=p.coords;showWalkPosition(p,false);$('nearby-status').textContent='Chargement des points publiés…';try{await refreshHeritage()}catch(e){if(active())$('nearby-status').textContent='Points publiés indisponibles. Réessaie avec une connexion.';return}if(!active())return;const results=sharedPois.filter(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lng)).map(x=>({point:x,dist:nearbyDistance(lat,lng,x.lat,x.lng)})).filter(x=>x.dist<=200).sort((a,b)=>a.dist-b.dist);$('nearby-status').textContent=(results.length?results.length+' point(s) publié(s) dans un rayon de 200 m.':'Aucun point d’intérêt publié dans un rayon de 200 m.')+' Précision GPS : ±'+Math.round(accuracy)+' m.';for(const {point,dist} of results){const b=document.createElement('button');const icon=document.createElement('span');icon.className='hdr-index-poi-icon';icon.innerHTML=hdrPoiGlyph(point.type);const title=document.createElement('span');title.textContent=point.nom+' · '+Math.round(dist)+' m';b.append(icon,title);b.onclick=()=>{d.close();stopWalk();map.setView([point.lat,point.lng],Math.max(17,map.getZoom()));showPoi(point)};$('nearby-list').append(b)}};
$('nearby-dialog').addEventListener('close',()=>{nearbyRequest++});
$('nearby-close').onclick=()=>$('nearby-dialog').close();$('layers-open').onclick=()=>$('layers-dialog').showModal();$('layers-close').onclick=()=>$('layers-dialog').close();const hdrFilterIds=['filter-seen','filter-unseen','filter-poi','filter-sector'];
function hdrSaveFilters(){try{localStorage.setItem('hdr-map-filters-v1',JSON.stringify(Object.fromEntries(hdrFilterIds.map(id=>[id,$(id).checked]))))}catch(e){console.warn('Filtres : stockage indisponible',e)}}
const hdrStoredFilters=hdrRead('hdr-map-filters-v1',{})||{};
// V1.12.9.1 — migrate three independent toggles into one, preserving an explicit new preference.
if(typeof hdrStoredFilters['filter-poi']!=='boolean')hdrStoredFilters['filter-poi']=['filter-info','filter-photo','filter-vestige'].some(id=>hdrStoredFilters[id]===true);
for(const id of hdrFilterIds){$(id).checked=typeof hdrStoredFilters[id]==='boolean'?hdrStoredFilters[id]:id==='filter-seen';$(id).onchange=()=>{hdrSaveFilters();refreshMap();renderPois();if(map&&boundsLayer){if($('filter-sector').checked)boundsLayer.addTo(map);else boundsLayer.remove()}};}


// Presentation only: keep the original OSM tile source and attribution.
function hdrMapAppearance(){let original=false;try{original=localStorage.getItem('hdr-map-appearance')==='original'}catch{}$('map').classList.toggle('hdr-map-heritage',!original)}

$('fiche').addEventListener('scroll',()=>{if(!discoveryArmed||!selected||!$('fiche').open||$('sheet-body').hidden||$('fiche').scrollTop<24)return;discoveryArmed=false;if(!visited.has(selected.id_rue)){visited.add(selected.id_rue);updateVisitLabel();save()}});$('undo-discovery').onclick=()=>{if(!selected)return;discoveryArmed=false;visited.delete(selected.id_rue);updateVisitLabel();save()};

function hdrApplySectors(id,values){const r=byId.get(id);if(!r)return;const sectors=String(Array.isArray(values)?values.join(' '):values||'').match(/S(?:0[1-9]|1[0-9]|20)/g)||[];r.secteurs=[...new Set(sectors)].sort();if(selected?.id_rue===id)$('details').textContent=r.secteurs.map(s=>Number(s.slice(1))+'e arrondissement').join(' · ')||'Secteur à préciser'}
async function hdrSyncSectors(){
 try{
  const d=await hdrPublicRead('secteurs',{}, {ttl:300000,timeout:14000});
  if(!d.secteurs)throw Error('Synchronisation indisponible');
  let changed=false;
  for(const [id,v] of Object.entries(d.secteurs)){const r=byId.get(id);if(!r)continue;const before=r.secteurs.join(',');hdrApplySectors(id,v);if(before!==r.secteurs.join(','))changed=true}
  hdrSectorsConfirmed=true;if(changed){refreshMap();render()}stats();
 }catch(e){console.warn('Secteurs: données statiques utilisées',e)}
}
// Mobile: swipe on the sheet, while normal vertical scrolling remains native.
(()=>{
 const sheet=$('fiche'),mobile=matchMedia('(max-width:999px)');let gesture=null,suppressUntil=0;
 const interactive=e=>e.target.closest('button,input,select,textarea,a,label,.compare-stage');
 sheet.addEventListener('touchstart',e=>{gesture=null;if(!mobile.matches||e.touches.length!==1||interactive(e)&&!e.target.closest('#sheet-expand'))return;const t=e.touches[0];gesture={x:t.clientX,y:t.clientY,top:sheet.scrollTop,expanded:!$('sheet-body').hidden};},{passive:true});
 sheet.addEventListener('touchmove',e=>{if(!gesture||e.touches.length!==1)return;const t=e.touches[0],dy=t.clientY-gesture.y,dx=t.clientX-gesture.x;if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>12){gesture=null;return}const reduce=gesture.expanded&&gesture.top<=1&&dy>10,expand=!gesture.expanded&&dy< -10;if((reduce||expand)&&e.cancelable)e.preventDefault();},{passive:false});
 sheet.addEventListener('touchend',e=>{if(!gesture)return;const g=gesture;gesture=null;const t=e.changedTouches[0];if(!t)return;const dy=t.clientY-g.y,dx=t.clientX-g.x;if(Math.abs(dy)<40||Math.abs(dy)<=Math.abs(dx))return;if(!g.expanded&&dy<0||g.expanded&&g.top<=1&&dy>0){suppressUntil=Date.now()+450;expandStreetSheet(dy<0)}},{passive:true});
 sheet.addEventListener('touchcancel',()=>gesture=null);
 sheet.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();suppressUntil=0}},true);
})();

function hdrAddressOrder(value){
 const number=String.raw`\d+(?:\s*(?:bis|ter|quater|[A-Z]))?(?:\s*[-–]\s*\d+(?:\s*(?:bis|ter|quater|[A-Z]))?)?`;
 const pair=new RegExp(String.raw`^(.+?),\s*(${number})\s*$`,'i');
 return String(value||'').split('\n').map(line=>{
 const clean=line.trim().replace(/\.$/,'');
 const parts=clean.split(/,\s*(?:et\s+|ainsi que\s+)|;\s*|\s+et\s+(?=[^,]+,\s*\d)/i);
 const matches=parts.map(x=>x.match(pair)); if(matches.some(x=>!x))return line;
 const types=/^(boulevards?|rues?|avenues?|places?|quais?|impasses?|passages?|allées?|routes?|cours|chemins?|squares?|ponts?)\s+/i;
 const first=matches[0][1].match(types); if(!first)return line;
 const singular=first[1].toLowerCase().replace(/s$/,''); const type=first[1].toLowerCase()==='cours'?'cours':singular;
 return matches.map((m,i)=>{let name=m[1].trim();if(i===0)name=name.replace(types,type+' ');else if(!types.test(name))name=type+' '+name;return m[2]+' '+name;}).join(' et ');
 }).join('\n');
}
const hdrParisQuartiers=[
'Saint-Germain-l’Auxerrois|Halles|Palais-Royal|Place-Vendôme','Gaillon|Vivienne|Mail|Bonne-Nouvelle','Arts-et-Métiers|Enfants-Rouges|Archives|Sainte-Avoye','Saint-Merri|Saint-Gervais|Arsenal|Notre-Dame','Saint-Victor|Jardin-des-Plantes|Val-de-Grâce|Sorbonne','Monnaie|Odéon|Notre-Dame-des-Champs|Saint-Germain-des-Prés','Saint-Thomas-d’Aquin|Invalides|École-Militaire|Gros-Caillou','Champs-Élysées|Faubourg-du-Roule|Madeleine|Europe','Saint-Georges|Chaussée-d’Antin|Faubourg-Montmartre|Rochechouart','Saint-Vincent-de-Paul|Porte-Saint-Denis|Porte-Saint-Martin|Hôpital-Saint-Louis','Folie-Méricourt|Saint-Ambroise|Roquette|Sainte-Marguerite','Bel-Air|Picpus|Bercy|Quinze-Vingts','Salpêtrière|Gare|Maison-Blanche|Croulebarbe','Montparnasse|Parc-de-Montsouris|Petit-Montrouge|Plaisance','Saint-Lambert|Necker|Grenelle|Javel','Auteuil|Muette|Porte-Dauphine|Chaillot','Ternes|Plaine-de-Monceaux|Batignolles|Épinettes','Grandes-Carrières|Clignancourt|Goutte-d’Or|Chapelle','Villette|Pont-de-Flandre|Amérique|Combat','Belleville|Saint-Fargeau|Père-Lachaise|Charonne'];
function hdrQuartierKey(v){return String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^quartier(?:de|du|des)?/,'');}
function hdrQuartierTags(root,quartiers,secteurs){
 const q=(Array.isArray(quartiers)?quartiers:String(quartiers||'').split(/[\n;]/)).map(x=>String(x).trim()).filter(Boolean);
 const ss=[...new Set((secteurs||[]).map(x=>Number(String(x).replace(/^S/i,''))).filter(n=>n>=1&&n<=20))].sort((a,b)=>a-b);
 if(!q.length&&!ss.length)return;
 const box=document.createElement('div');box.className='fiche-field';const h=document.createElement('h3');h.textContent='Quartiers';box.append(h);
 const lookup=new Map();hdrParisQuartiers.forEach((v,i)=>v.split('|').forEach(x=>lookup.set(hdrQuartierKey(x),i+1)));
 const groups=new Map(ss.map(n=>[n,[]]));const other=[];
 for(const v of q){const n=lookup.get(hdrQuartierKey(v));if(groups.has(n))groups.get(n).push(v);else other.push(v);}
 function row(n,items){const tags=document.createElement('div');tags.className='hdr-fiche-tags hdr-quartier-row';function tag(v,cls){const t=document.createElement('span');t.className='hdr-fiche-tag '+cls;t.textContent=v;tags.append(t)}if(n)tag(n+(n===1?'er':'e')+' arrondissement','secteur');items.forEach(v=>tag(v,'quartier'));box.append(tags);}
 groups.forEach((items,n)=>row(n,items));if(other.length)row(null,other);root.append(box);
}
function hdrFactCards(root,f){const grid=document.createElement('div');grid.className='hdr-fact-grid';for(const [label,value] of [['Type de voie',f.type_voie],['Siècle',f.siecle],['Longueur',f.longueur_m?f.longueur_m+' m':''],['Largeur',f.largeur_m?f.largeur_m+' m':'']]){if(!String(value||'').trim())continue;const c=document.createElement('div');c.className='hdr-fact';const l=document.createElement('span');l.textContent=label;const v=document.createElement('strong');v.textContent=value;c.append(l,v);grid.append(c)}if(grid.childElementCount)root.append(grid)}

// Use the measured layout viewport in iOS standalone, without subtracting safe areas twice.
(function(){function resize(){if(!matchMedia('(max-width:999px)').matches){document.documentElement.style.removeProperty('--hdr-viewport-height');return;}const h=Math.max(window.innerHeight,document.documentElement.clientHeight);if(h>0)document.documentElement.style.setProperty('--hdr-viewport-height',h+'px');}resize();window.addEventListener('resize',resize);window.addEventListener('pageshow',resize);window.addEventListener('orientationchange',()=>setTimeout(resize,250));})();


// V1.12.9.1 — independent remote version check, including iOS standalone.
(function hdrUpdatePrompt(){
 const CURRENT='1.12.9.1', sw='serviceWorker' in navigator?navigator.serviceWorker:null;
 const banner=$('hdr-update-banner'),title=$('hdr-update-title'),status=$('hdr-update-status'),now=$('hdr-update-now'),later=$('hdr-update-later'),manual=$('hdr-update-check'),manualStatus=$('hdr-update-check-status');
 let reg=null,available=null,dismissed=null,mode=null,working=false,checking=null,lastCheck=0,navigating=false;
 const parseVersion=v=>{const m=String(v??'').trim().match(/^v?(\d+(?:\.\d+){2,4})$/i);return m?m[1]:null};
 function newer(a,b){const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d>0}return false}
 function busyNow(){return !!(document.querySelector('dialog[open]')||window.hdrDrawingLayer||(typeof busy!=='undefined'&&busy)||document.querySelector('#poi-form button[type=submit]:disabled,#photo-form button[type=submit]:disabled,#migrate-pois:disabled'))}
 function setNotice(next,heading,message){
  mode=next;title.textContent=heading;status.textContent=message;
  now.textContent=next==='installed'?'OK':'Installer la mise à jour';
  later.hidden=next==='installed';now.disabled=false;later.disabled=false;banner.hidden=false;
 }
 function showAvailable(version,force=false){
  if(!version||!newer(version,CURRENT))return;
  if(!available||newer(version,available)){available=version;dismissed=null}
  if(force)dismissed=null;
  manualStatus.textContent='Version V'+available+' disponible.';
  if(!working&&!navigating&&dismissed!==available)setNotice('available','Nouvelle mise à jour disponible','V'+available+' est prête à être installée.');
 }
 function showInstalled(){
  if(available||working||navigating)return;
  setNotice('installed','Mise à jour installée','Tu utilises désormais la V'+CURRENT+'.');
 }
 // iOS may activate a waiting worker when all application windows are closed.
 // Acknowledge the real installed version rather than pretending it is pending.
 try{
  const previous=parseVersion(localStorage.getItem('hdr-ui-version-v1'));
  const hadProfile=!!hdrProfile;
  if((previous&&newer(CURRENT,previous))||(!previous&&hadProfile))showInstalled();
  localStorage.setItem('hdr-ui-version-v1',CURRENT);
 }catch(e){}
 // Remove the one-time explicit-update URL marker after launch without reloading.
 try{const u=new URL(location.href);if(u.searchParams.has('hdr-update')){u.searchParams.delete('hdr-update');u.searchParams.delete('hdr-refresh');history.replaceState(null,'',u.href)}}catch(e){}
 async function remoteRequest(path,param,timeoutMs=8000){
  const u=new URL(path,location.href);u.searchParams.set(param,Date.now().toString());
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeoutMs);
  try{const r=await fetch(u,{cache:'no-store',signal:c.signal,credentials:'same-origin'});if(!r.ok)throw Error('HTTP '+r.status);return await r.text()}finally{clearTimeout(timer)}
 }
 function workerVersion(worker){
  if(!worker||typeof MessageChannel==='undefined')return Promise.resolve(null);
  return new Promise(resolve=>{
   const channel=new MessageChannel();let finished=false;
   const finish=v=>{if(finished)return;finished=true;clearTimeout(timer);channel.port1.close();resolve(parseVersion(v))};
   const timer=setTimeout(()=>finish(null),1500);
   channel.port1.onmessage=e=>finish(e.data?.version);
   try{worker.postMessage({type:'HDR_GET_VERSION'},[channel.port2])}catch(e){finish(null)}
  });
 }
 async function inspectWaiting(){
  if(!reg?.waiting||working||navigating)return;
  const v=await workerVersion(reg.waiting);if(v&&newer(v,CURRENT))showAvailable(v);
 }
 const watched=new WeakSet();
 function watch(worker){if(!worker||watched.has(worker))return;watched.add(worker);worker.addEventListener('statechange',()=>{if(worker.state==='installed')setTimeout(inspectWaiting,0)});if(worker.state==='installed')inspectWaiting()}
 function checkUpdate(force=false){
  if(document.hidden||working||navigating)return Promise.resolve();
  if(navigator.onLine===false){if(force)manualStatus.textContent='Hors connexion : vérification indisponible.';return Promise.resolve()}
  if(checking)return checking;
  if(!force&&Date.now()-lastCheck<15000)return Promise.resolve();
  lastCheck=Date.now();if(force){dismissed=null;manualStatus.textContent='Vérification en cours…';manual.disabled=true}
  // The text file is always fetched from the network and never from the service-worker cache.
  checking=(async()=>{
   try{const raw=await remoteRequest('./version.txt','hdr-check');const v=parseVersion(raw);if(!v)throw Error('Version invalide');
    if(newer(v,CURRENT))showAvailable(v,force);
    else if(available)showAvailable(available,force);
    else manualStatus.textContent='V'+CURRENT+' : application à jour.';
   }catch(e){if(!available)manualStatus.textContent='Vérification indisponible. Réessaie plus tard.';else showAvailable(available,force)}
   finally{checking=null;manual.disabled=false}
  })();
  if(reg){reg.update().then(inspectWaiting).catch(()=>{})}
  return checking;
 }
 function fail(message){working=false;now.disabled=false;later.disabled=false;status.textContent=message}
 function freshNavigation(target){
  if(navigating)return;
  if(busyNow()){fail('Termine d’abord ton action en cours.');return}
  navigating=true;
  const u=new URL('./',location.href);u.searchParams.set('hdr-update',target);u.searchParams.set('hdr-refresh',Date.now().toString());location.replace(u.href);
 }
 async function activateWaiting(target){
  const worker=reg?.waiting;if(!worker)return;
  const v=await workerVersion(worker);if(!v||newer(target,v)||!newer(v,CURRENT))return;
  // Activation is best-effort. The explicit navigation below can also install
  // a release in browsers that do not yet have a functioning service worker.
  await new Promise(resolve=>{
   let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);worker.removeEventListener('statechange',changed);resolve()};
   const changed=()=>{if(worker.state==='activated'||worker.state==='redundant')finish()};
   const timer=setTimeout(finish,3500);worker.addEventListener('statechange',changed);
   try{worker.postMessage({type:'HDR_ACTIVATE_UPDATE'});changed()}catch(e){finish()}
  });
 }
 later.onclick=()=>{dismissed=available;banner.hidden=true};
 now.onclick=async()=>{
  if(working||navigating)return;
  if(mode==='installed'){banner.hidden=true;mode=null;return}
  if(!available)return;
  if(navigator.onLine===false){fail('Reconnecte-toi à Internet pour actualiser.');return}
  if(busyNow()){fail('Termine d’abord ton action en cours.');return}
  working=true;now.disabled=true;later.disabled=true;status.textContent='Vérification de la nouvelle version…';
  let target=available;
  try{
   // Avoid reloading into a partially deployed GitHub Pages build.
   const html=await remoteRequest('./index.html','hdr-probe');
   if(!html.includes('app.js?v='+target+'"')){fail('La version est encore en cours de déploiement. Réessaie dans quelques instants.');return}
   status.textContent='Mise à jour en cours…';
   if(reg){await Promise.race([reg.update().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,3000))]);await activateWaiting(target)}
   freshNavigation(target);
  }catch(e){fail('Actualisation indisponible. Réessaie dans quelques instants.')}
 };
 manual.onclick=()=>checkUpdate(true);
 // All these entry points also run in standalone mode; none reloads on its own.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});
 window.addEventListener('pageshow',()=>checkUpdate());
 window.addEventListener('focus',()=>checkUpdate());
 window.addEventListener('online',()=>checkUpdate(true));
 setInterval(()=>checkUpdate(),60000);
 checkUpdate(true);
 if(sw){
  sw.register('./sw.js',{updateViaCache:'none'}).then(registration=>{
   reg=registration;reg.addEventListener('updatefound',()=>watch(reg.installing));watch(reg.installing);inspectWaiting();
   reg.update().then(inspectWaiting).catch(()=>{});
  }).catch(e=>console.warn('Installation hors connexion indisponible :',e));
  sw.addEventListener('controllerchange',()=>{if(!working)inspectWaiting()});
 }
})();
