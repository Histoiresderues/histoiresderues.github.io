// HdR — map overlay manager, independent of discovery progress and sector data.
const HDR_PERSONAL_LAYER_KEY='hdr-personal-layers-v1',HDR_OVERLAY_PREF_KEY='hdr-overlay-preferences-v1';
const hdrDesktopLayers=matchMedia('(min-width:1000px)');
let hdrPersonalLayers=hdrRead(HDR_PERSONAL_LAYER_KEY,[]),hdrHistoricalLayers=[],hdrHistoricalSources=[],hdrOverlayPrefs=hdrRead(HDR_OVERLAY_PREF_KEY,{})||{},hdrOverlayObjects=new Map(),hdrDrawing=null,hdrLayersInitialized=false;
if(!Array.isArray(hdrPersonalLayers))hdrPersonalLayers=[];
window.hdrDrawingLayer=false;
const hdrColor=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v:'#a1653b';
function hdrCleanGeoJSON(data,maxPositions=60000){
 let count=0;const coord=p=>{if(!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90)throw Error('Coordonnées WGS84 invalides. Exporte en EPSG:4326.');if(++count>maxPositions)throw Error('Tracé trop complexe. Simplifie le fichier GeoJSON.');return [p[0],p[1]]};
 const list=(a,min,fn)=>{if(!Array.isArray(a)||a.length<min)throw Error('Géométrie incomplète.');return a.map(fn)};
 const line=a=>list(a,2,coord),ring=a=>{const r=list(a,4,coord);if(r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1])throw Error('Le contour polygonal doit être fermé.');return r},polygon=a=>list(a,1,ring);
 const geo=g=>{if(!g||typeof g!=='object')throw Error('Géométrie absente.');const a=g.coordinates;switch(g.type){case 'Point':return {type:g.type,coordinates:coord(a)};case 'MultiPoint':return {type:g.type,coordinates:list(a,1,coord)};case 'LineString':return {type:g.type,coordinates:line(a)};case 'MultiLineString':return {type:g.type,coordinates:list(a,1,line)};case 'Polygon':return {type:g.type,coordinates:polygon(a)};case 'MultiPolygon':return {type:g.type,coordinates:list(a,1,polygon)};default:throw Error('Type de géométrie non pris en charge : '+String(g.type))}};
 const features=data?.type==='FeatureCollection'?data.features:data?.type==='Feature'?[data]:[{type:'Feature',geometry:data}];
 if(!Array.isArray(features)||!features.length||features.length>3000)throw Error('Le GeoJSON doit contenir 1 à 3 000 objets.');
 return {type:'FeatureCollection',features:features.map(f=>{if(f?.type!=='Feature')throw Error('Objet GeoJSON invalide.');return {type:'Feature',properties:{},geometry:geo(f.geometry)}})};
}
function hdrLayerRecord(value,maxPositions){
 if(!value||typeof value.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(value.id)||typeof value.name!=='string'||!value.name.trim())throw Error('Nom ou identifiant de filtre invalide.');
 return {id:value.id,name:value.name.trim().slice(0,80),source:String(value.source||'').slice(0,200),attribution:String(value.attribution||value.source||'').slice(0,200),note:String(value.note||'').slice(0,260),color:hdrColor(value.color),geojson:hdrCleanGeoJSON(value.geojson,maxPositions)};
}
function hdrOverlayKey(group,id){return group+':'+id}
function hdrEscapeHtml(s){return String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))}
function hdrApplyOverlay(group,record,enabled){
 if(!map)return;const key=hdrOverlayKey(group,record.id);const old=hdrOverlayObjects.get(key);if(!enabled||(group==='personal'&&!hdrDesktopLayers.matches)){if(old){old.remove();hdrOverlayObjects.delete(key)}return}
 if(old)return;
 const historical=group==='historical',color=hdrColor(record.color);
 if(historical&&!map.getPane('hdr-historical')){const pane=map.createPane('hdr-historical');pane.style.zIndex='390';pane.style.pointerEvents='none'}
 const pane=historical?'hdr-historical':'overlayPane';
 const options={pane,interactive:false,style:{color,weight:historical?2.7:3,opacity:.92,fillOpacity:historical?.16:.07},pointToLayer:(_,latlng)=>L.circleMarker(latlng,{pane,interactive:false,radius:5,color,fillColor:color,fillOpacity:.85,weight:2}),attribution:record.attribution?hdrEscapeHtml(record.attribution):undefined};
 const layer=L.geoJSON(record.geojson,options).addTo(map);hdrOverlayObjects.set(key,layer);
}
function hdrSetOverlay(group,record,enabled){const key=hdrOverlayKey(group,record.id);hdrOverlayPrefs[key]=enabled;try{localStorage.setItem(HDR_OVERLAY_PREF_KEY,JSON.stringify(hdrOverlayPrefs))}catch(e){$('mapstatus').textContent='Préférences de filtres non sauvegardées.'}hdrApplyOverlay(group,record,enabled)}
function hdrRenderOverlayFilters(){
 for(const [group,items,root,title] of [['historical',hdrHistoricalLayers,$('historical-filters'),'Contours historiques'],['personal',hdrPersonalLayers,$('personal-filters'),'Mes filtres']]){
  root.replaceChildren();if(group==='personal'&&(!hdrDesktopLayers.matches||!items.length))continue;
  const h=document.createElement('h3');h.textContent=title;root.append(h);
  if(!items.length){const p=document.createElement('p');p.textContent='Aucun contour historique installé. Les données géographiques doivent être intégrées au dépôt.';root.append(p);continue}
  for(const record of items){const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');input.type='checkbox';input.checked=hdrOverlayPrefs[hdrOverlayKey(group,record.id)]===true;input.onchange=()=>hdrSetOverlay(group,record,input.checked);name.textContent=record.name;
   if(group==='historical'){const swatch=document.createElement('span');swatch.className='hdr-history-swatch';swatch.style.backgroundColor=record.color;swatch.setAttribute('aria-hidden','true');name.className='hdr-history-name';label.append(input,swatch,name)}else{name.style.color=record.color;label.append(input,name)}
   label.title=[record.note,record.source].filter(Boolean).join(' — ');root.append(label);hdrApplyOverlay(group,record,input.checked)}
  if(group==='historical'&&hdrHistoricalSources.length){
   const details=document.createElement('details'),summary=document.createElement('summary');details.className='hdr-history-sources';summary.textContent='Sources et précision des tracés';details.append(summary);
   const p=document.createElement('p');p.textContent='Les tracés représentent les ouvrages ou leurs restitutions, pas nécessairement les limites administratives de Paris à une date donnée.';details.append(p);
   for(const record of items){if(!record.note)continue;const line=document.createElement('p'),strong=document.createElement('strong');strong.textContent=record.name+' : ';line.append(strong,document.createTextNode(record.note));details.append(line)}
   for(const source of hdrHistoricalSources){const p=document.createElement('p'),link=document.createElement('a');link.textContent=source.name;link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';p.append(link,document.createTextNode(' — '+source.license+'. '+source.credit));details.append(p)}
   root.append(details);
  }
 }
}
function hdrPersonalSave(next){const json=JSON.stringify(next);if(json.length>1250000)throw Error('Trop de données locales : exporte puis retire les filtres inutilisés.');localStorage.setItem(HDR_PERSONAL_LAYER_KEY,json);hdrPersonalLayers=next}
function hdrDownloadJSON(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/geo+json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200)}
function hdrRenderPersonalList(){
 const root=$('custom-layer-list');root.replaceChildren();
 for(const record of hdrPersonalLayers){const row=document.createElement('div'),title=document.createElement('strong');title.textContent=record.name;title.style.color=record.color;row.append(title);if(record.source){const p=document.createElement('p');p.className='stat-note';p.textContent=record.source;row.append(p)}
  const make=(name,action)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=action;row.append(b)};
  make('Voir',()=>{if(!map)return;hdrSetOverlay('personal',record,true);hdrRenderOverlayFilters();$('custom-layers-dialog').close();const layer=hdrOverlayObjects.get(hdrOverlayKey('personal',record.id));if(layer?.getBounds().isValid())map.fitBounds(layer.getBounds(),{padding:[35,35],maxZoom:17})});
  make('Exporter',()=>hdrDownloadJSON({...record.geojson,features:record.geojson.features.map(f=>({...f,properties:{nom:record.name,source:record.source,couleur:record.color}}))},'filtre-'+record.id+'.geojson'));
  make('Supprimer',()=>{if(!confirm('Supprimer le filtre personnel « '+record.name+' » ?'))return;try{hdrPersonalSave(hdrPersonalLayers.filter(x=>x.id!==record.id));hdrSetOverlay('personal',record,false);hdrRenderPersonalList();hdrRenderOverlayFilters()}catch(e){$('custom-layer-status').textContent=e.message}});
  root.append(row);
 }
 if(hdrPersonalLayers.length){const b=document.createElement('button');b.type='button';b.textContent='Exporter le catalogue pour GitHub';b.onclick=()=>{if(confirm('Exporter tous les filtres personnels dans un fichier que tu pourras publier sur GitHub ? Ils resteront privés tant que tu ne verses pas le fichier.'))hdrDownloadJSON({version:1,layers:hdrPersonalLayers},'contours-historiques.json')};root.append(b)}
 else{const p=document.createElement('p');p.className='stat-note';p.textContent='Aucun filtre personnel.';root.append(p)}
}
function hdrLayerInput(){const name=$('custom-layer-name').value.trim();if(!name)throw Error('Donne un nom au filtre.');return {id:crypto.randomUUID(),name,source:$('custom-layer-source').value.trim(),color:hdrColor($('custom-layer-color').value)}}
function hdrAddPersonal(meta,data){const layer=hdrLayerRecord({...meta,geojson:data});hdrPersonalSave([...hdrPersonalLayers,layer]);hdrSetOverlay('personal',layer,true);hdrRenderPersonalList();hdrRenderOverlayFilters();return layer}
function hdrOpenPersonal(){if(!hdrDesktopLayers.matches||!map)return;$('layers-dialog').close();$('custom-layer-status').textContent='';hdrRenderPersonalList();$('custom-layers-dialog').showModal()}
$('custom-layers-open').onclick=$('custom-map-open').onclick=hdrOpenPersonal;
$('custom-layers-close').onclick=()=>$('custom-layers-dialog').close();
$('custom-import').onchange=async e=>{try{if(!hdrDesktopLayers.matches||!map)return;const f=e.target.files[0];if(!f)return;if(f.size>800000)throw Error('Fichier trop volumineux (800 Ko maximum). Simplifie le tracé.');const meta=hdrLayerInput();const data=JSON.parse(await f.text());hdrAddPersonal(meta,data);$('custom-layer-status').textContent='Filtre ajouté. Il est actif sur la carte.'}catch(err){$('custom-layer-status').textContent=err.message}finally{e.target.value=''}};
function hdrDrawRender(){
 if(!hdrDrawing)return;const {points,kind,color}=hdrDrawing;
 hdrDrawing.preview.clearLayers();for(const p of points)L.circleMarker(p,{radius:4,color,fillOpacity:1,interactive:false}).addTo(hdrDrawing.preview);
 if(points.length>=2){const path=kind==='polygon'&&points.length>=3?L.polygon(points,{color,weight:3,fillOpacity:.1,interactive:false}):L.polyline(points,{color,weight:3,interactive:false});path.addTo(hdrDrawing.preview)}
 const min=kind==='polygon'?3:2;$('custom-draw-status').textContent=points.length+' point(s) · '+(points.length<min?'Clique sur la carte pour ajouter des sommets.':'Le tracé peut être enregistré.');$('custom-finish').disabled=points.length<min;$('custom-undo').disabled=!points.length;
}
function hdrDrawClick(e){if(!hdrDrawing)return;const p=[e.latlng.lat,e.latlng.lng];if(hdrDrawing.points.some(q=>q[0]===p[0]&&q[1]===p[1]))return;hdrDrawing.points.push(p);hdrDrawRender()}
function hdrStopDrawing(){if(!hdrDrawing)return;hdrDrawing.preview.remove();map.off('click',hdrDrawClick);hdrDrawing=null;window.hdrDrawingLayer=false;$('custom-draw-panel').hidden=true;$('map').style.cursor='';for(const id of ['add-poi','walk-toggle','nearby-open','layers-open','custom-map-open'])$(id).disabled=false;renderPois();refreshMap()}
$('custom-draw').onclick=()=>{try{if(!map||!hdrDesktopLayers.matches)return;const meta=hdrLayerInput();stopWalk();placingPoi=false;hdrDrawing={...meta,kind:$('custom-layer-kind').value,points:[],preview:L.layerGroup().addTo(map)};window.hdrDrawingLayer=true;$('custom-layers-dialog').close();tab('carte');$('custom-draw-panel').hidden=false;$('custom-draw-label').textContent='Tracer : '+meta.name;$('map').style.cursor='crosshair';for(const id of ['add-poi','walk-toggle','nearby-open','layers-open','custom-map-open'])$(id).disabled=true;refreshMap();renderPois();map.on('click',hdrDrawClick);hdrDrawRender()}catch(e){$('custom-layer-status').textContent=e.message}};
$('custom-undo').onclick=()=>{if(hdrDrawing){hdrDrawing.points.pop();hdrDrawRender()}};
$('custom-cancel').onclick=()=>{if(!hdrDrawing||hdrDrawing.points.length&&!confirm('Abandonner ce tracé non enregistré ?'))return;hdrStopDrawing()};
$('custom-finish').onclick=()=>{if(!hdrDrawing)return;try{const d=hdrDrawing,coords=d.points.map(p=>[p[1],p[0]]);if(coords.length<(d.kind==='polygon'?3:2))return;const geometry=d.kind==='polygon'?{type:'Polygon',coordinates:[[...coords,coords[0]]]}:{type:'LineString',coordinates:coords};hdrAddPersonal(d,geometry);hdrStopDrawing();$('mapstatus').textContent='Filtre personnel enregistré.'}catch(e){$('custom-draw-status').textContent=e.message}};
hdrDesktopLayers.addEventListener?.('change',()=>{if(!hdrDesktopLayers.matches){hdrStopDrawing();if($('custom-layers-dialog').open)$('custom-layers-dialog').close();for(const record of hdrPersonalLayers)hdrApplyOverlay('personal',record,false)}hdrRenderOverlayFilters()});
async function hdrInitCustomLayers(){
 if(hdrLayersInitialized)return;hdrLayersInitialized=true;
 hdrPersonalLayers=hdrPersonalLayers.flatMap(value=>{try{return [hdrLayerRecord(value)]}catch{return []}});hdrRenderOverlayFilters();
 try{const res=await fetch('data/contours-historiques.json',{cache:'no-cache'});if(!res.ok)return;const catalog=await res.json();if(catalog.version!==1||!Array.isArray(catalog.layers)||catalog.layers.length>100)throw Error('Catalogue invalide.');const ids=new Set();hdrHistoricalLayers=catalog.layers.map(x=>hdrLayerRecord(x,200000)).filter(x=>{if(ids.has(x.id))return false;ids.add(x.id);return true});
 hdrHistoricalSources=(Array.isArray(catalog.sources)?catalog.sources:[]).slice(0,20).flatMap(source=>{try{const url=new URL(source.url);if(url.protocol!=='https:')return [];return [{name:String(source.name||'Source').slice(0,160),url:url.href,license:String(source.license||'').slice(0,60),credit:String(source.credit||'').slice(0,600)}]}catch{return []}});
 hdrRenderOverlayFilters()}catch(e){console.warn('Contours historiques:',e.message)}
}
if(map)hdrInitCustomLayers();
