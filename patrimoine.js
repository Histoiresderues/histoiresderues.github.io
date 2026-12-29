// Shared heritage; local progress and legacy points remain untouched.
const localPois=pois.slice();let sharedPois=[],photoParent=null,heritageUpdatedAt=0;
async function heritageRead(action,params={}){const u=new URL(API_URL);u.searchParams.set('action',action);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);const r=await fetch(u,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d.success)throw Error(d.erreur||'Lecture impossible');return d;}
async function refreshHeritage(){let offset=0,all=[];do{const d=await heritageRead('points',{ville:'PARIS',offset});all.push(...d.points);offset=d.next_offset;}while(offset!==null);heritageUpdatedAt=Date.now();sharedPois=all.map(p=>({...p,id:p.id_point,lat:p.latitude,lng:p.longitude,type:p.type_point||p.categorie,shared:true}));const migrated=JSON.parse(localStorage.getItem('hdr-migrated-pois')||'{}');pois=[...localPois.filter(p=>!migrated[p.id]),...sharedPois];renderPois();stats();if(typeof renderPointIndex==='function'&&!$('point-index').hidden)renderPointIndex();}
function identity(){if(!hdrProfile)throw Error('Renseigne ton prénom avant de publier.');return {auteur:hdrProfile.name,id_contributeur:hdrProfile.id};}
async function jpeg64(file){let b=await compressPhoto(file);if(b.size>1000000)throw Error('Image trop volumineuse après compression.');return await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(b)});}
async function publishPhoto(parent,file,meta,id){const result=await contrib({action:'ajouter_photo',...identity(),...parent,...meta,id_import:id,image:await jpeg64(file),droits_confirmes:true});hdrRecordContribution("photo",result.id_photo||id);return result;}
function photoComparison(root,before,after,compact=false){
 const a=safePhoto(before.url),b=safePhoto(after.url);if(!a||!b)return;
 const wrap=document.createElement('section');wrap.className='photo-compare';const title=document.createElement('h3');title.textContent='Autrefois / Aujourd’hui';
 const stage=document.createElement('div');stage.className='compare-stage';const old=new Image(),now=new Image();old.src=a;now.src=b;old.alt='Photographie ancienne';now.alt='Photographie actuelle';old.referrerPolicy=now.referrerPolicy='no-referrer';
 const line=document.createElement('div');line.className='compare-line';line.setAttribute('aria-hidden','true');const slider=document.createElement('input');slider.type='range';slider.min='0';slider.max='100';slider.value='50';slider.setAttribute('aria-label','Part visible de la photographie actuelle');
 const update=()=>{now.style.clipPath=`inset(0 ${100-Number(slider.value)}% 0 0)`;line.style.left=slider.value+'%'};slider.addEventListener('input',update);stage.append(old,now,line,slider);update();const note=document.createElement('p');note.textContent='Aujourd’hui à gauche · Autrefois à droite. Fais glisser le curseur.';if(!compact)wrap.append(title);wrap.append(stage,note);root.append(wrap);
}
// Prefer the published street identifier. For legacy points without it, match
// the full geocoded street name, never a nearby but different street.
function hdrStreetKey(value){return norm(value).replace(/[’'–—-]/g,' ').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()}
function hdrStreetFromAddress(address){return hdrStreetKey(String(address||'').trim().replace(/\s*[,;]?\s*(?:75\d{3}|751\d{2})\s*(?:Paris.*)?$/i,'').replace(/\s*[,;]?\s+Paris(?:\s+\d{1,2}(?:e|er)?)?$/i,'').replace(/^\d+\s*(?:bis|ter|quater|[a-z](?=[\s,]))?\s*(?:[-–]\s*\d+\s*(?:bis|ter|quater)?)?[\s,]+/i,'').replace(/,\s*\d+(?:\s*(?:bis|ter|quater))?$/i,''))}
let hdrStreetNamesSource=null,hdrStreetNames=new Map();
function hdrStreetForPoint(p){
 if(p.id_rue)return byId.get(p.id_rue)||null;
 const key=hdrStreetFromAddress(p.adresse);if(!key)return null;
 if(hdrStreetNamesSource!==rues){hdrStreetNamesSource=rues;hdrStreetNames=new Map();for(const r of rues){const k=hdrStreetKey(r.nom),items=hdrStreetNames.get(k)||[];items.push(r);hdrStreetNames.set(k,items)}}
 const matches=hdrStreetNames.get(key)||[];
 if(matches.length===1)return matches[0];
 if(matches.length>1){const sector=pointSector(p);const scoped=matches.filter(r=>sector&&r.secteurs.includes(sector));if(scoped.length===1)return scoped[0]}
 return null;
}
function hdrPhotoCaption(p){
 const c=document.createElement('figcaption');c.className='hdr-photo-caption';
 const title=document.createElement('strong');title.className='hdr-photo-title';title.textContent=p.legende|| (p.role_photo==='AVANT'?'Autrefois':p.role_photo==='APRES'?'Aujourd’hui':'Photographie');
 const source=document.createElement('small');source.textContent=[p.source?'Source : '+p.source:'Source non renseignée',p.auteur,p.date_photo,p.licence].filter(Boolean).join(' · ');
 const author=document.createElement('small');author.textContent=p.contributeur?'Publié par '+p.contributeur:'Auteur de la publication non renseigné';
 c.append(title,source,author);return c;
}
function hdrPhotoNavigation(img,label,action){
 if(!action)return;img.classList.add('hdr-linked-photo');img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label',label);
 img.onclick=action;img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}};
}
function hdrStreetPhotoReferences(photos){
 const root=$('street-photo-sources');
 for(const p of photos){
  const entry=document.createElement('div');entry.className='hdr-source-group';
  entry.append(hdrPhotoCaption(p));root.append(entry);
 }
 hdrUpdateStreetSources();
}
function hdrGalleryItems(root,photos,onPhoto,refresh,street=false){
 const before=photos.find(p=>p.role_photo==='AVANT'),after=photos.find(p=>p.role_photo==='APRES');
 const pair=before&&after&&safePhoto(before.url)&&safePhoto(after.url);
 if(pair)photoComparison(root,before,after,street);
 for(const p of photos){
  const url=safePhoto(p.url);if(!url)continue;
  const f=document.createElement('figure'),img=document.createElement('img');img.src=url;img.loading='lazy';img.alt=p.legende||'Photographie';img.referrerPolicy='no-referrer';
  hdrPhotoNavigation(img,onPhoto?.label,onPhoto?.action);
  if(street){
   // The slider already exposes both images; keep linked images clickable via one discreet link underneath.
   if(pair&&(p===before||p===after))continue;
   f.append(img);
   const caption=[p.legende,p.date_photo].filter(Boolean).join(' · ');
   if(caption){const c=document.createElement('figcaption');c.className='hdr-street-caption';c.textContent=caption;f.append(c)}
  }else{f.append(img,hdrPhotoCaption(p));f.append(manageButtons(p,false,refresh))}
  root.append(f);
 }
 if(street&&pair){
  const c=document.createElement('p');c.className='hdr-street-caption';c.textContent=[before.legende,after.legende].filter(Boolean).join(' / ');if(c.textContent)root.append(c);
  if(onPhoto)hdrGalleryLink(root,onPhoto.label,onPhoto.action);
 }
 if(street)hdrStreetPhotoReferences(photos);
}
function hdrPointFromStreet(p){if($('fiche').open)$('fiche').close();showPoi(p)}
function hdrStreetFromPoint(r){if($('poi-dialog').open)$('poi-dialog').close();if(!hdrOpenStreet(r))return;expandStreetSheet(true);hdrLoadStreetGallery();requestAnimationFrame(()=>$('sheet-photos').scrollIntoView({block:'start'}))}
function hdrGalleryLink(root,label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;root.append(b)}
const hdrGalleryGeneration=new WeakMap();
async function gallery(root,type,id,valid=()=>true){
 const seq=(hdrGalleryGeneration.get(root)||0)+1;hdrGalleryGeneration.set(root,seq);const callerValid=valid;valid=()=>callerValid()&&hdrGalleryGeneration.get(root)===seq;
 root.textContent='Chargement des photographies…';
 if(type==='RUE'){$('street-photo-sources').replaceChildren();hdrUpdateStreetSources()}
 const refresh=()=>{heritageUpdatedAt=0;return gallery(root,type,id,callerValid)};
 const direct=heritageRead('photos',{type,id});
 // The shared list already contains street identifiers. Refresh for the latest
 // addresses, but permit the cached list to remain usable if this read fails.
 const related=type==='RUE'&&Date.now()-heritageUpdatedAt>45000?refreshHeritage().then(()=>true).catch(()=>false):Promise.resolve(true);
 try{
  const [d,pointsFresh]=await Promise.all([direct,related]);if(!valid())return;root.replaceChildren();
  let total=d.photos.length;
  const point=type==='POINT_INTERET'?sharedPois.find(p=>p.id===id):null,r=point?hdrStreetForPoint(point):null;
  const onPhoto=r?{label:'Voir les photos de '+r.nom,action:()=>hdrStreetFromPoint(r)}:null;
  hdrGalleryItems(root,d.photos,onPhoto,refresh,type==='RUE');
  if(r)hdrGalleryLink(root,'Voir les photos de '+r.nom,()=>hdrStreetFromPoint(r));
  if(type==='RUE'){
   const linked=sharedPois.filter(p=>hdrStreetForPoint(p)?.id_rue===id);
   let failed=!pointsFresh;
   // Small batches avoid flooding Apps Script when many points share a street.
   for(let i=0;i<linked.length;i+=3){
    const group=linked.slice(i,i+3);
    const results=await Promise.allSettled(group.map(p=>heritageRead('photos',{type:'POINT_INTERET',id:p.id})));
    if(!valid())return;
    results.forEach((result,j)=>{if(result.status!=='fulfilled'){failed=true;return}const photos=result.value.photos;if(!photos.length)return;const p=group[j];total+=photos.length;const action=()=>hdrPointFromStreet(p);hdrGalleryItems(root,photos,{label:'Ouvrir '+p.nom,action},refresh,true)});
   }
   if(failed){const note=document.createElement('p');note.textContent='Certaines photos de points d’intérêt n’ont pas pu être actualisées.';root.append(note);hdrGalleryLink(root,'Réessayer',refresh)}
   else if(!total){root.replaceChildren()}
  }else if(!total){const note=document.createElement('p');note.textContent='Aucune photographie publiée.';root.prepend(note);if(root.closest('.hdr-poi-gallery-top'))note.hidden=true}
 }catch(e){if(valid()){root.textContent='Galerie indisponible : '+e.message;hdrGalleryLink(root,'Réessayer',refresh)}}
}
let galleryStreet=null;
function hdrResetStreetGallery(){galleryStreet=null;const root=$('street-gallery');hdrGalleryGeneration.set(root,(hdrGalleryGeneration.get(root)||0)+1);root.replaceChildren();$('street-photo-sources').replaceChildren();hdrUpdateStreetSources();}
function hdrLoadStreetGallery(force=false){if(!selected||!$('fiche').open||(!force&&galleryStreet===selected.id_rue))return;const id=selected.id_rue;galleryStreet=id;return gallery($('street-gallery'),'RUE',id,()=>selected?.id_rue===id&&$('fiche').open);}
if($('street-photo'))$('street-photo').onclick=()=>{if(!selected)return;photoParent={type_fiche:'RUE',id_fiche:selected.id_rue,role_photo:'GALERIE'};$('photo-form').reset();$('photo-status').textContent='';$('photo-dialog').showModal();};
$('photo-close').onclick=()=>$('photo-dialog').close();$('photo-form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('[type=submit]'),d=new FormData(f);b.disabled=true;try{const meta=Object.fromEntries(['legende','date_photo','photographe','source','licence'].map(k=>[k,d.get(k)]));await publishPhoto(photoParent,d.get('image'),meta,crypto.randomUUID());$('photo-dialog').close();hdrLoadStreetGallery(true);}catch(err){$('photo-status').textContent=err.message;}finally{b.disabled=false;}};
// V1.12.1 : un carnet de consultation, les commandes de photo étant réservées à l’édition.
function hdrPoiText(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el}
function hdrPoiSourceLink(parent,text,url){
 try{const u=new URL(String(url||''));if(!['http:','https:'].includes(u.protocol))throw Error();const a=hdrPoiText('a','',text||'Consulter la source');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);return}catch{}
 if(text)parent.append(hdrPoiText('p','',text));
}
function hdrPoiSources(root,p,photos=null,error=false){
 root.replaceChildren(hdrPoiText('summary','','Sources et références'));
 const text=hdrPoiText('div','hdr-source-group');text.append(hdrPoiText('h3','','Texte'));
 if(p.source||p.url_source)hdrPoiSourceLink(text,p.source,p.url_source);
 else text.append(hdrPoiText('p','','Source documentaire non renseignée.'));
 if(p.contributeur)text.append(hdrPoiText('p','','Publié par '+p.contributeur));
 root.append(text);
 const images=hdrPoiText('div','hdr-source-group');images.append(hdrPoiText('h3','','Photographies'));
 if(error)images.append(hdrPoiText('p','','Sources des photographies indisponibles. Réessaie de charger les images.'));
 else if(photos===null)images.append(hdrPoiText('p','','Chargement des références…'));
 else if(!photos.length)images.append(hdrPoiText('p','','Aucune photographie publiée.'));
 else for(const photo of photos){
  const block=hdrPoiText('div','hdr-source-entry');
  block.append(hdrPoiText('strong','',photo.legende||(p.type==='photo'?(photo.role_photo==='AVANT'?'Autrefois':photo.role_photo==='APRES'?'Aujourd’hui':'Photographie'):'Photographie ou illustration')));
  block.append(hdrPoiText('p','', [photo.source?'Source : '+photo.source:'Source non renseignée',photo.auteur,photo.date_photo,photo.licence].filter(Boolean).join(' · ')));
  if(photo.contributeur)block.append(hdrPoiText('p','','Publié par '+photo.contributeur));
  images.append(block);
 }
 root.append(images);
}
function hdrPoiRenderImages(root,p,photos){
 root.replaceChildren();
 const before=p.type==='photo'&&photos.find(x=>x.role_photo==='AVANT'&&safePhoto(x.url)),after=p.type==='photo'&&photos.find(x=>x.role_photo==='APRES'&&safePhoto(x.url));
 if(before&&after)photoComparison(root,before,after,true);
 for(const photo of photos){
  if(before&&after&&(photo===before||photo===after))continue;
  const url=safePhoto(photo.url);if(!url)continue;
  const figure=hdrPoiText('figure','hdr-poi-image-card'),img=hdrPoiText('img','');
  img.src=url;img.alt=photo.legende||'Photographie de '+p.nom;img.referrerPolicy='no-referrer';img.loading='lazy';figure.append(img);
  if(p.type==='photo'&&(!before||!after)){
   const label=photo.role_photo==='AVANT'?'Autrefois':photo.role_photo==='APRES'?'Aujourd’hui':'';
   if(label)figure.append(hdrPoiText('figcaption','hdr-poi-period',label));
  }
  root.append(figure);
 }
 root.hidden=!root.children.length;
}
const originalShowPoi=showPoi;
showPoi=async function(p,resume=false){
 if(!p?.shared)return originalShowPoi(p,resume);
 const view=++poiView;clearPhotoUrls();
 const dialog=$('poi-dialog'),root=$('poi-content');
 $('poi-title').textContent=p.nom;$('poi-form').hidden=true;root.replaceChildren();
 const card=hdrPoiText('div','hdr-poi-details hdr-poi-reading-card');
 const type=hdrPoiText('span','hdr-poi-kind',hdrPoiLabel(p.type));type.dataset.kind=p.type;card.append(type);
 const images=hdrPoiText('div','hdr-poi-gallery hdr-poi-reading-images','Chargement des photographies…');card.append(images);
 if(p.adresse)card.append(hdrPoiText('p','hdr-poi-address',p.adresse));
 field(card,'Description',p.description);
 if(p.histoire&&p.histoire!==p.description)field(card,'Histoire',p.histoire);
 root.append(card);
 const r=hdrStreetForPoint(p);
 if(r)hdrGalleryLink(root,'Voir les photos de '+r.nom,()=>hdrStreetFromPoint(r));
 const locateButton=hdrPoiText('button','hdr-poi-locate','Voir sur la carte');locateButton.type='button';locateButton.disabled=!map;locateButton.onclick=()=>locateIndexPoint(p);
 const refresh=async deleted=>{
  await refreshHeritage();if(view!==poiView||!dialog.open)return;
  if(deleted){dialog.close();return}
  const updated=sharedPois.find(x=>x.id===p.id);if(updated)await showPoi(updated);else dialog.close();
 };
 const sources=hdrPoiText('details','hdr-reference-disclosure hdr-poi-references');
 hdrPoiSources(sources,p);
 root.append(locateButton,manageButtons(p,true,refresh),sources);
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 const valid=()=>view===poiView&&dialog.open;
 async function loadImages(){
  images.hidden=false;images.textContent='Chargement des photographies…';hdrPoiSources(sources,p);
  try{
   const data=await heritageRead('photos',{type:'POINT_INTERET',id:p.id});if(!valid())return;
   const photos=Array.isArray(data.photos)?data.photos:[];
   hdrPoiRenderImages(images,p,photos);hdrPoiSources(sources,p,photos);
  }catch(e){if(!valid())return;images.textContent='Photographies indisponibles.';hdrGalleryLink(images,'Réessayer',loadImages);hdrPoiSources(sources,p,null,true)}
 }
 await loadImages();
};
// Le gestionnaire n'est ouvert que depuis la modification de la fiche. Il conserve
// les opérations existantes sur chaque photographie sans encombrer sa consultation.
let hdrPoiManagerGeneration=0;
function hdrOpenPoiPhotoManager(p){return hdrOpenPhotoManager(p.nom,'POINT_INTERET',p.id,async()=>{const updated=sharedPois.find(x=>x.id===p.id)||p;if($('poi-dialog').open)await showPoi(updated);});}
function hdrOpenStreetPhotoManager(r){return hdrOpenPhotoManager(r.nom,'RUE',r.id_rue,async()=>{if(selected?.id_rue===r.id_rue&&$('fiche').open)await hdrLoadStreetGallery(true);});}
function hdrOpenPhotoManager(name,type,id,onRefresh){
 const dlg=$('poi-photo-manager'),list=$('poi-photo-manager-list');if(!dlg||!list)return;
 $('poi-photo-manager-title').textContent='Photographies · '+name;
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
 const render=async()=>{
  const seq=++hdrPoiManagerGeneration;list.textContent='Chargement des photographies…';
  try{
   const data=await heritageRead('photos',{type,id});if(!dlg.open||seq!==hdrPoiManagerGeneration)return;
   list.replaceChildren();if(!data.photos.length)list.append(hdrPoiText('p','','Aucune photographie publiée.'));
   for(const photo of data.photos){
    const row=hdrPoiText('div','hdr-poi-manager-photo'),url=safePhoto(photo.url);
    if(url){const img=hdrPoiText('img','');img.src=url;img.alt=photo.legende||'Photographie';img.loading='lazy';img.referrerPolicy='no-referrer';row.append(img)}
    row.append(hdrPhotoCaption(photo),manageButtons(photo,false,async()=>{
     await onRefresh();
     await render();
    }));
    list.append(row);
   }
  }catch(err){if(!dlg.open||seq!==hdrPoiManagerGeneration)return;list.textContent='Photographies indisponibles : '+err.message;hdrGalleryLink(list,'Réessayer',render)}
 };
 const form=$('poi-photo-manager-upload'),status=$('poi-photo-manager-status'),publish=$('poi-photo-manager-publish');
 let uploading=false;
 status.textContent='';
 const uploader=hdrMakeContributionPhotos($('poi-photo-manager-input'),{onChange:selected=>publish.disabled=uploading||!selected});
 const close=()=>{if(uploading)return;if(uploader.selected()&&!confirm('Fermer sans publier les photographies encore sélectionnées ?'))return;dlg.close()};
 $('poi-photo-manager-close').onclick=$('poi-photo-manager-x').onclick=close;
 dlg.oncancel=e=>{e.preventDefault();close()};
 form.onsubmit=async e=>{
  e.preventDefault();if(uploading)return;
  let files;try{files=uploader.readAll()}catch(err){status.textContent=err.message;return}
  if(!files.length)return;
  uploading=true;uploader.lock(true);publish.disabled=true;$('poi-photo-manager-close').disabled=$('poi-photo-manager-x').disabled=true;
  let confirmed=0;
  try{
   for(const [i,photo] of files.entries()){
    status.textContent='Publication de la photo '+(i+1)+' sur '+files.length+'…';
    await publishPhoto({type_fiche:type,id_fiche:id,role_photo:'GALERIE'},photo.file,photo.meta,photo.id);photo.complete();confirmed++;
   }
   status.textContent=confirmed===1?'Photographie publiée.':confirmed+' photographies publiées.';
  }catch(err){status.textContent='Publication partielle ou non confirmée : '+err.message+'. Réessaie avec les photographies encore sélectionnées.'}
  finally{
   if(confirmed){try{await render();await onRefresh()}catch(err){status.textContent+=' Actualisation indisponible : rouvre la fiche.'}}
   uploading=false;uploader.lock(false);publish.disabled=!uploader.selected();$('poi-photo-manager-close').disabled=$('poi-photo-manager-x').disabled=false;
  }
 };
 render();
}
async function publishPoint(p,id){const result=await contrib({action:'ajouter_point',...identity(),id_import:id,nom:p.nom,adresse:p.adresse||'',description:p.description||'',latitude:p.lat,longitude:p.lng,type_point:p.type});hdrRecordContribution("point",result.id_point||id);return result;}
// V1.11.9 : les photos et leurs droits sont renseignés dans le formulaire.
let pendingPoint=null,hdrPoiPublishing=false,hdrPoiExtraPhotos=null;
const hdrPoiPrimaryIds={old:null,new:null};
function hdrPoiHasPrimary(){return !!$('photo-old').files[0]||($('poi-type').value==='photo'&&!!$('photo-new').files[0])||!!pendingPoint?.hasPhoto}
function hdrPoiInitExtra(){hdrPoiExtraPhotos=hdrMakeContributionPhotos($('poi-extra-photos'),{initial:false,canAdd:()=>hdrPoiHasPrimary()||!!hdrPoiExtraPhotos?.selected()})}
function hdrPoiSyncPhotos(resetRights=false){
 const historical=$('poi-type').value==='photo';
 $('poi-form').querySelector('.hdr-poi-photos').dataset.mode=historical?'photo':'info';
 $('poi-photo-old-label').textContent=historical?'Photo ancienne':'Photo ou illustration';
 $('poi-photo-new-card').hidden=!historical;
 $('photo-new').disabled=!historical;
 let any=false;
 for(const key of ['old','new']){
  const active=(key==='old'||historical)&&!!$('photo-'+key).files[0];
  const meta=$('poi-meta-'+key);
  meta.hidden=!active;meta.disabled=!active;
  any=any||active;
 }
 $('poi-rights').hidden=!any;
 const rights=$('poi-rights-confirm');rights.disabled=!any;
 if(resetRights||!any)rights.checked=false;
 hdrPoiExtraPhotos?.update();
}
function hdrPoiResetPhotos(){pendingPoint=null;hdrPoiPrimaryIds.old=hdrPoiPrimaryIds.new=null;hdrPoiInitExtra();hdrPoiSyncPhotos(true)}
$('poi-type').addEventListener('change',()=>hdrPoiSyncPhotos(true));
for(const key of ['old','new']){
 $('photo-'+key).addEventListener('change',()=>{
  hdrPoiPrimaryIds[key]=null;
  $('poi-source-'+key).value='';$('poi-licence-'+key).value='';
  hdrPoiSyncPhotos(true);
 });
 $('poi-own-'+key).onclick=()=>{
  $('poi-source-'+key).value='Photo personnelle';
  $('poi-licence-'+key).value='Photo personnelle — publication autorisée';
  $('poi-rights-confirm').checked=false;
 };
}
hdrPoiInitExtra();hdrPoiSyncPhotos(true);
$('poi-dialog').addEventListener('cancel',e=>{if(hdrPoiPublishing)e.preventDefault()});
$('poi-form').onsubmit=async e=>{
 e.preventDefault();if(hdrPoiPublishing)return;
 const f=e.target,b=f.querySelector('[type=submit]'),status=$('poi-save-status');
 if(!poiPosition){status.textContent='Valide d’abord une adresse.';return;}
 const d=Object.fromEntries(new FormData(f));
 const historical=d.type==='photo';
 const primary=(historical?[['AVANT','old'],['APRES','new']]:[['GALERIE','old']]).map(([role,key])=>({
  role,key,file:$('photo-'+key).files[0],source:$('poi-source-'+key).value.trim(),licence:$('poi-licence-'+key).value.trim()
 })).filter(x=>x.file);
 if(primary.some(x=>!x.licence)){status.textContent='Renseigne la licence ou l’autorisation pour chaque image.';return;}
 if(primary.length&&!$('poi-rights-confirm').checked){status.textContent='Confirme les droits de publication des images.';return;}
 let extra;try{extra=hdrPoiExtraPhotos.readAll()}catch(err){status.textContent=err.message;return}
 // Une photo supplémentaire est toujours une image de galerie : le couple avant/après reste distinct.
 const files=[...primary.map(x=>({...x,meta:{source:x.source,licence:x.licence},id:hdrPoiPrimaryIds[x.key]||(hdrPoiPrimaryIds[x.key]=crypto.randomUUID()),complete:()=>{$('photo-'+x.key).value='';hdrPoiPrimaryIds[x.key]=null;pendingPoint.hasPhoto=true}})),...extra.map(x=>({...x,role:'GALERIE'}))];
 if(!hdrPoiHasPrimary()&&extra.length){status.textContent='Sélectionne d’abord une photographie principale.';return;}
 const point={nom:d.nom,adresse:d.adresse,description:d.description,type:d.type,lat:poiPosition.lat,lng:poiPosition.lng};
 const key=JSON.stringify(point);
 if(pendingPoint&&pendingPoint.key!==key){status.textContent='Une publication a déjà été tentée pour ce point. Rétablis les informations initiales avant de réessayer, pour éviter de créer un doublon.';return;}
 if(!pendingPoint)pendingPoint={key,id:crypto.randomUUID(),id_point:null,hasPhoto:false};
 const id=pendingPoint.id;
 hdrPoiPublishing=true;
 const controls=[...f.querySelectorAll('input,select,textarea,button'),$('poi-close'),$('poi-close-top')];
 const previous=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);hdrPoiExtraPhotos.lock(true);
 status.textContent='Publication du point…';
 try{
  if(!pendingPoint.id_point){const result=await publishPoint(point,id);if(!result.id_point)throw Error('Identifiant de publication absent');pendingPoint.id_point=result.id_point;}
  for(const [i,x] of files.entries()){
   status.textContent='Publication de la photo '+(i+1)+' sur '+files.length+'…';
   await publishPhoto({type_fiche:'POINT_INTERET',id_fiche:pendingPoint.id_point,role_photo:x.role},x.file,x.meta,x.id);
   pendingPoint.hasPhoto=true;x.complete();
  }
  pendingPoint=null;$('poi-dialog').close();await refreshHeritage();
 }catch(err){
  status.textContent='Publication non confirmée ou partielle : '+err.message+'. Les photos non confirmées restent sélectionnées. Réessaie sans modifier les informations du point.';
 }finally{
  hdrPoiPublishing=false;controls.forEach((el,i)=>el.disabled=previous[i]);hdrPoiExtraPhotos.lock(false);hdrPoiSyncPhotos(false);
 }
};
$('migrate-pois').onclick=async()=>{if(!confirm('Publier les anciens points locaux et leurs images ? Confirme que tu disposes des droits.'))return;const licence=prompt('Licence ou autorisation des anciennes images :');if(!licence)return;const b=$('migrate-pois');b.disabled=true;try{const done=JSON.parse(localStorage.getItem('hdr-migrated-pois')||'{}');for(const p of localPois){if(done[p.id])continue;if(p.ancienne||p.actuelle)throw Error('Un ancien point contient un lien externe : migration manuelle nécessaire.');const result=await publishPoint(p,p.id);for(const [k,role] of [['ancienne','AVANT'],['actuelle','APRES']])if(p.photos?.[k]){const blob=await photoOp('readonly',s=>s.get(p.photos[k]));if(!blob)throw Error('Image locale introuvable');await publishPhoto({type_fiche:'POINT_INTERET',id_fiche:result.id_point,role_photo:role},blob,{licence},p.id+'-'+role);}done[p.id]=result.id_point;localStorage.setItem('hdr-migrated-pois',JSON.stringify(done));}await refreshHeritage();$('migration-status').textContent='Migration terminée. Les originaux locaux sont conservés.';}catch(e){$('migration-status').textContent=e.message;}finally{b.disabled=false;}};
refreshHeritage().catch(e=>{$('migration-status').textContent='Patrimoine partagé indisponible : '+e.message;});

// Edition des contributions dans un carnet commun, sans saisies natives successives.
// Le formulaire conserve les champs envoyés à l’API ; aucune relocalisation implicite.
let hdrHeritageEdit=null,hdrHeritageBusy=false;
function hdrOpenHeritageEditor(p,point,refresh){
 if(hdrHeritageBusy)return;
 const dialog=$('heritage-editor'),root=$('heritage-editor-fields');
 root.replaceChildren();
 $('heritage-editor-title').textContent=point?p.nom:'Modifier la photographie';
 $('heritage-editor-status').textContent='';
 $('heritage-editor-save').disabled=false;
 $('heritage-editor-x').disabled=$('heritage-editor-close').disabled=false;
 const fields=point?[
  ['nom','Nom',p.nom,200,true],['type_point','Catégorie',hdrPoiType(p.type),0,true,'select'],['adresse','Adresse',p.adresse,300,false],['description','Description',p.description,5000,false,'textarea']
 ]:[
  ['legende','Légende',p.legende,1000,false,'textarea'],['date_photo','Date',p.date_photo,80,false],['auteur','Photographe',p.auteur,200,false],['source','Source',p.source,500,false],['licence','Licence ou autorisation',p.licence,200,true]
 ];
 for(const [key,label,value,max,required,type] of fields){
  const wrap=document.createElement('label'),name=document.createElement('span');
  name.textContent=label;
  const input=document.createElement(type==='textarea'?'textarea':type==='select'?'select':'input');
  input.name=key;input.required=required;
  if(type==='select'){
   for(const [code,label] of [['info','Point d’intérêt'],['photo','Photo d’antan'],['vestige','Vestiges']]){const opt=document.createElement('option');opt.value=code;opt.textContent=label;input.append(opt)}
   input.value=value;
  }else{
   input.maxLength=max;input.value=value||'';
   if(type==='textarea'){input.rows=4;input.addEventListener('input',()=>hdrFitHeritageText(input))}
   else input.type='text';
  }
  wrap.append(name,input);
  if(point&&key==='adresse'){const note=document.createElement('small');note.className='hdr-heritage-help';note.textContent='Modifier l’adresse ne déplace pas le point sur la carte.';wrap.append(note)}
  root.append(wrap);
 }
 if(point){
  const photos=hdrPoiText('button','hdr-poi-manage-photos','Gérer les photographies');photos.type='button';
  photos.onclick=()=>{
   const data=new FormData($('heritage-editor-form'));
   if(fields.some(([key,,value])=>String(data.get(key)||'').trim()!==String(value||'').trim())){
    $('heritage-editor-status').textContent='Enregistre tes modifications avant de gérer les photographies.';return;
   }
   dialog.close();hdrOpenPoiPhotoManager(p);
  };
  root.append(photos);
 }
 hdrHeritageEdit={id:point?p.id:p.id_photo,kind:point?'point':'photo',refresh,fields:fields.map(x=>x[0]),saved:false};
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 requestAnimationFrame(()=>root.querySelectorAll('textarea').forEach(hdrFitHeritageText));
}
function hdrFitHeritageText(input){input.style.height='auto';input.style.height=Math.max(92,Math.min(input.scrollHeight+2,300))+'px'}
$('heritage-editor-x').onclick=$('heritage-editor-close').onclick=()=>{if(!hdrHeritageBusy)$('heritage-editor').close()};
$('heritage-editor').addEventListener('cancel',e=>{if(hdrHeritageBusy)e.preventDefault()});
$('heritage-editor').addEventListener('close',()=>{if(!$('heritage-editor').open)hdrHeritageEdit=null});
$('heritage-editor-form').onsubmit=async e=>{
 e.preventDefault();const edit=hdrHeritageEdit;
 if(!edit||edit.saved||hdrHeritageBusy)return;
 const f=e.target,d=new FormData(f),values=Object.fromEntries(edit.fields.map(k=>[k,String(d.get(k)||'').trim()]));
 const status=$('heritage-editor-status');
 if(edit.kind==='point'&&!['info','photo','vestige'].includes(values.type_point)){status.textContent='Choisis une catégorie valide.';return}
 if((edit.kind==='point'&&!values.nom)||(edit.kind==='photo'&&!values.licence)){status.textContent='Renseigne les champs obligatoires.';return}
 hdrHeritageBusy=true;
 const controls=[...f.querySelectorAll('input,textarea,select,button'),$('heritage-editor-x')],previous=controls.map(el=>el.disabled);
 controls.forEach(el=>el.disabled=true);status.textContent='Enregistrement en cours…';
 try{
  await contrib({action:'modifier_'+edit.kind,id:edit.id,...identity(),...values});edit.saved=true;
  status.textContent='Modifications enregistrées. Actualisation…';
  // Ne pas renouveler une écriture réussie si seule l’actualisation échoue.
  try{await edit.refresh(false);$('heritage-editor').close()}
  catch(err){status.textContent='Modifications enregistrées. L’affichage n’a pas pu être actualisé : '+err.message+'. Ferme puis rouvre la fiche lorsque la connexion sera rétablie.'}
 }catch(err){status.textContent='Enregistrement non confirmé : '+err.message+'. Tes modifications restent dans ce formulaire.'}
 finally{hdrHeritageBusy=false;controls.forEach((el,i)=>el.disabled=previous[i]);if(edit.saved)$('heritage-editor-save').disabled=true}
};
function manageButtons(p,point,refresh){
 const box=document.createElement('div');box.className='heritage-actions '+(point?'hdr-point-actions':'hdr-photo-actions');
 const id=point?p.id:p.id_photo,kind=point?'point':'photo';
 const edit=document.createElement('button'),del=document.createElement('button'),status=document.createElement('p');
 edit.type=del.type='button';edit.className='hdr-heritage-modify';edit.textContent=point?'Modifier la fiche':'Modifier';
 del.className='hdr-heritage-delete';del.textContent=point?'Supprimer le point':'Supprimer';
 status.className='hdr-heritage-status';status.setAttribute('role','status');
 edit.onclick=()=>hdrOpenHeritageEditor(p,point,refresh);
 del.onclick=async()=>{
  if(del.disabled||!confirm('Retirer ce contenu pour tous les utilisateurs ? Il restera archivé.'))return;
  edit.disabled=del.disabled=true;status.textContent='Suppression en cours…';let removed=false;
  try{await contrib({action:'supprimer_'+kind,id,...identity()});removed=true;await refresh(true)}
  catch(e){status.textContent=removed?'Contenu archivé. Actualisation impossible : '+e.message:'Suppression non confirmée : '+e.message}
  finally{edit.disabled=del.disabled=removed}
 };
 box.append(edit,del,status);return box;
}

// Public heritage index. Sector fallback uses official arrondissement polygons.
let pointLimit=100,pointIndexRequest=0,pointIndexBusy=false,pointIndexError='';
const pointSectorCache=new Map();
function insideRing(x,y,ring){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [a,b]=ring[i],[c,d]=ring[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}return inside;}
function insidePolygon(x,y,poly){return poly.length>0&&insideRing(x,y,poly[0])&&!poly.slice(1).some(r=>insideRing(x,y,r));}
function pointSector(p){if(/^S(0[1-9]|1[0-9]|20)$/.test(p.id_secteur))return p.id_secteur;const key=p.lat+','+p.lng;if(pointSectorCache.has(key))return pointSectorCache.get(key);if(!arr?.features)return '';for(const f of arr.features){const g=f.geometry;if(!g)continue;const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];if(!polys.some(poly=>insidePolygon(p.lng,p.lat,poly)))continue;const props=f.properties||{};const raw=props.c_ar??props.c_arinsee??props.l_ar??props.l_aroff??'';const m=String(raw).match(/^(?:751)?(\d{1,2})(?:\D|$)/);const n=m?Number(m[1]):0;if(n>=1&&n<=20){const result='S'+String(n).padStart(2,'0');pointSectorCache.set(key,result);return result;}}return '';}
function pointDate(value){const s=String(value||'');const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);return m?new Date(+m[3],+m[2]-1,+m[1],+(m[4]||0),+(m[5]||0),+(m[6]||0)).getTime():Date.parse(s)||0;}
function locateIndexPoint(p){if(!map)return;$('poi-dialog').close();stopWalk();tab('carte');$('filter-'+hdrPoiType(p.type)).checked=true;hdrSaveFilters();renderPois();requestAnimationFrame(()=>{map.invalidateSize();map.setView([p.lat,p.lng],Math.max(17,map.getZoom()));});}
function renderPointIndex(){const q=norm($('point-search').value),sector=$('point-sector').value,type=$('point-type').value;const items=sharedPois.filter(p=>(!sector||pointSector(p)===sector)&&(!type||p.type===type)&&norm([p.nom,p.adresse,p.description,p.contributeur].join(' ')).includes(q));items.sort((a,b)=>($('point-sort').value==='recent'?pointDate(b.date_modification)-pointDate(a.date_modification):0)||a.nom.localeCompare(b.nom,'fr'));$('point-count').textContent=pointIndexBusy?'Chargement des points publiés…':pointIndexError?pointIndexError:items.length?items.length+' point(s) d’intérêt':'Aucun point d’intérêt correspondant.';$('point-list').replaceChildren();for(const p of items.slice(0,pointLimit)){const b=document.createElement('button');b.type='button';b.className='point-index-row';const title=document.createElement('strong');title.textContent=p.nom;const icon=document.createElement('span');icon.className='hdr-index-poi-icon';icon.innerHTML=hdrPoiGlyph(p.type);title.prepend(icon);const detail=document.createElement('small');const s=pointSector(p);detail.textContent=[p.adresse,s?Number(s.slice(1))+'e arrondissement':'Secteur non renseigné',p.type==='photo'?'Photos':p.type==='vestige'?'Vestige':'Point historique'].filter(Boolean).join(' · ');b.append(title,detail);b.onclick=()=>showPoi(p);$('point-list').append(b);}$('point-more').hidden=items.length<=pointLimit;}
async function refreshPointIndex(){const seq=++pointIndexRequest;pointIndexBusy=true;pointIndexError='';renderPointIndex();try{await refreshHeritage();}catch(e){if(seq===pointIndexRequest)pointIndexError='Actualisation impossible. Les derniers résultats disponibles sont conservés.';}finally{if(seq===pointIndexRequest){pointIndexBusy=false;renderPointIndex();}}}
function switchIndex(points,fav=false){favoriteMode=fav;limit=100;$('index-favorites').setAttribute('aria-pressed',String(fav));render();$('street-index').hidden=points;$('point-index').hidden=!points;$('index-streets').setAttribute('aria-pressed',String(!points&&!fav));$('index-points').setAttribute('aria-pressed',String(points));if(points)refreshPointIndex();}
$('point-sector').add(new Option('Tous les secteurs',''));for(let i=1;i<=20;i++)$('point-sector').add(new Option(i+'e arrondissement','S'+String(i).padStart(2,'0')));
$('index-favorites').onclick=()=>switchIndex(false,true);$('index-streets').onclick=()=>switchIndex(false);$('index-points').onclick=()=>switchIndex(true);$('point-refresh').onclick=refreshPointIndex;$('point-more').onclick=()=>{pointLimit+=100;renderPointIndex();};for(const id of ['point-search','point-sector','point-type','point-sort'])$(id).addEventListener(id==='point-search'?'input':'change',()=>{pointLimit=100;renderPointIndex();});
