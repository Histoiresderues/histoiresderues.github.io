const CONTRIB='https://script.google.com/macros/s/AKfycbyIvwelPYYoxsm_7poiKNl1SJUieiZO4gu6KTiPoAbNLd7J03X3AzzHS8vCPlNpsyp4ag/exec';
const EDIT_FIELDS={ORIGINE_NOM:'Origine du nom',HISTOIRE:'Histoire',ANCIENS_NOMS:'Autres noms',ANECDOTES:'Anecdotes'};
let editing=null,busy=false,editorRequest=0,hdrStreetPhotoInput=null;
async function contrib(body){const c=new AbortController();const timer=setTimeout(()=>c.abort(),30000);try{const r=await fetch(CONTRIB,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(body),credentials:'omit',signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d.success)throw Error(d.erreur||'Requête refusée');hdrInvalidateMutation(body);return d}finally{clearTimeout(timer)}}

// A draft is private to this profile/device and street. Only an acknowledged
// publication, an identical confirmed server state, or an explicit discard clears it.
const hdrDraftKey=id=>'hdr-rue-draft-v1:'+String(hdrProfile?.id||'local')+':'+id;
function hdrDraftRead(key){try{const d=JSON.parse(localStorage.getItem(key)||'null');return d&&d.original&&d.champs&&typeof d.revision==='string'?d:null}catch{return null}}
function hdrUpdateDraftBadge(r=selected){$('edit-rue').textContent=r&&hdrDraftRead(hdrDraftKey(r.id_rue))?'Reprendre le brouillon':'Modifier la fiche'}
function hdrDraftValues(){const champs={...editing.original,...Object.fromEntries(new FormData($('editor-form')))};if(typeof editing.original.SECTEURS==='string'){const codes=[...$('editor-form').querySelectorAll('.hdr-sector-editor input:checked')].map(x=>x.value);const previous=hdrEditorSectorCodes(editing.original.SECTEURS);champs.SECTEURS=codes.join(',')===previous.join(',')?editing.original.SECTEURS:codes.join('\n');}return champs}
function hdrChanged(original,champs){return Object.keys(champs).filter(k=>champs[k]!==original[k])}
function hdrDraftStore(champs=hdrDraftValues(),attempted=editing?.attempted||false){
 if(!editing)return false;const key=editing.key;
 try{
  if(!hdrChanged(editing.original,champs).length&&!attempted){localStorage.removeItem(key);$('editor-discard').hidden=true;return true}
  localStorage.setItem(key,JSON.stringify({original:editing.original,champs,revision:editing.revision,attempted,date:new Date().toISOString()}));$('editor-discard').hidden=false;return true;
 }catch(e){$('editor-status').textContent='Stockage local indisponible : garde cette fenêtre ouverte et copie ton texte avant de fermer.';return false}
}
function hdrEditorSectorCodes(raw){return [...new Set(String(raw||'').match(/S(?:0[1-9]|1[0-9]|20)/g)||[])].sort()}
function hdrEditorFields(champs){
 const root=$('editor-fields');root.replaceChildren();if(typeof hdrMakeContributionPhotos==='function')hdrStreetPhotoInput=hdrMakeContributionPhotos($('editor-photo-input'));
 const textResize=t=>{t.style.height='auto';t.style.height=Math.max(t.dataset.empty==='true'?72:92,Math.min(t.scrollHeight+2,300))+'px'};
 for(const [k,title] of Object.entries(EDIT_FIELDS)){
  const l=document.createElement('label'),name=document.createElement('span'),t=document.createElement('textarea');
  name.textContent=title;t.name=k;t.maxLength=12000;t.value=champs[k]||'';t.dataset.empty=String(!t.value);t.rows=2;
  t.addEventListener('input',()=>{t.dataset.empty=String(!t.value);textResize(t)});l.append(name,t);root.append(l);requestAnimationFrame(()=>textResize(t));
 }
 if(typeof champs.SECTEURS==='string'){
  const group=document.createElement('details');group.className='hdr-sector-disclosure';
  const summary=document.createElement('summary'),title=document.createElement('span'),count=document.createElement('span'),tags=document.createElement('div'),field=document.createElement('div');
  title.textContent='Secteurs associés';count.className='hdr-sector-count';summary.append(title,count);tags.className='hdr-sector-current';field.className='hdr-sector-editor';field.setAttribute('role','group');field.setAttribute('aria-label','Sélectionner un ou plusieurs arrondissements');
  const active=hdrEditorSectorCodes(champs.SECTEURS);
  function updateTags(){
   const codes=[...field.querySelectorAll('input:checked')].map(x=>x.value);count.textContent=codes.length?codes.length+' sélectionné'+(codes.length===1?'':'s'):'Aucun';
   tags.replaceChildren();if(!codes.length){const none=document.createElement('span');none.className='hdr-sector-none';none.textContent='Secteur à définir';tags.append(none)}
   for(const code of codes){const n=Number(code.slice(1)),tag=document.createElement('span');tag.textContent=n+(n===1?'er':'e')+' arrondissement';tags.append(tag)}
  }
  for(let i=1;i<=20;i++){const code='S'+String(i).padStart(2,'0'),label=document.createElement('label'),input=document.createElement('input'),caption=document.createElement('span');input.type='checkbox';input.value=code;input.checked=active.includes(code);caption.textContent=i+(i===1?'er':'e');input.setAttribute('aria-label',caption.textContent+' arrondissement');label.append(input,caption);field.append(label)}
  field.addEventListener('change',updateTags);group.append(summary,field);root.append(group,tags);updateTags();
 }
 if(typeof hdrOpenStreetPhotoManager==='function'){const manage=document.createElement('button');manage.type='button';manage.className='hdr-street-manage-photos';manage.textContent='Gérer les photographies';manage.onclick=()=>{if(!busy&&editing){const r=byId.get(editing.id);if(r)hdrOpenStreetPhotoManager(r)}};root.append(manage)}
}
$('edit-rue').onclick=async()=>{
 if(!selected)return;const request=++editorRequest,r=selected,key=hdrDraftKey(r.id_rue);editing=null;hdrStreetPhotoInput=null;$('editor-photo-input').hidden=true;$('editor-title').textContent=r.nom;$('editor-fields').replaceChildren();$('editor-status').textContent='Chargement…';$('editor-save').disabled=true;$('editor-discard').hidden=true;$('editor').showModal();$('editor').scrollTop=0;
 const draft=hdrDraftRead(key);
 if(draft){let archived=false;const retired=['DATE_CREATION','LIEN_COMPLEMENTAIRE'].filter(k=>Object.hasOwn(draft.champs,k)&&draft.champs[k]!==draft.original[k]);if(retired.length){try{localStorage.setItem(key+':archives-v118',JSON.stringify({date:draft.date,champs:Object.fromEntries(retired.map(k=>[k,draft.champs[k]]))}));archived=true}catch(e){$('editor-status').textContent='Brouillon ancien non ouvert : stockage local indisponible. Réessaie après avoir libéré de l’espace.';return}}editing={id:r.id_rue,key,revision:draft.revision,original:draft.original,attempted:!!draft.attempted};hdrEditorFields(draft.champs);$('editor-status').textContent='Brouillon local récupéré. Les modifications ne sont pas encore confirmées en ligne.'+(archived?' Les modifications des champs retirés sont archivées sur cet appareil, sans publication.':'');$('editor-discard').hidden=false;$('editor-save').disabled=false;return}
 try{const d=await contrib({action:'lire',id:r.id_rue});if(request!==editorRequest||!$('editor').open)return;editing={id:r.id_rue,key,revision:d.revision,original:d.champs,attempted:false};hdrEditorFields(d.champs);$('editor-status').textContent='';$('editor-save').disabled=false}catch(e){if(request===editorRequest&&$('editor').open)$('editor-status').textContent='Chargement impossible : '+e.message+'. Ferme puis réessaie.'}
};
const hdrAutoDraft=()=>{if(editing&&!busy&&hdrDraftStore())$('editor-status').textContent=$('editor-discard').hidden?'':'Brouillon enregistré sur cet appareil.'};
$('editor-fields').addEventListener('input',hdrAutoDraft);$('editor-fields').addEventListener('change',hdrAutoDraft);
$('editor-x').onclick=$('editor-close').onclick=()=>{if(!busy){if(hdrStreetPhotoInput?.selected()&&!confirm('Les photos non publiées ne seront pas conservées en fermant. Fermer ?'))return;if(editing&&!hdrDraftStore()&&!confirm('Le brouillon local n’a pas pu être sauvegardé. Fermer quand même ?'))return;$('editor').close()}};
$('editor').addEventListener('cancel',e=>{if(busy||hdrStreetPhotoInput?.selected()&&!confirm('Les photos non publiées seront retirées. Fermer ?')||editing&&!hdrDraftStore()&&!confirm('Le brouillon local n’a pas pu être sauvegardé. Fermer quand même ?'))e.preventDefault()});
$('editor').addEventListener('close',()=>{editorRequest++;editing=null;hdrUpdateDraftBadge()});
$('editor-discard').onclick=()=>{if(!editing||busy||!confirm('Supprimer définitivement ce brouillon de cet appareil ?'))return;try{localStorage.removeItem(editing.key)}catch(e){$('editor-status').textContent='Impossible de supprimer le brouillon.';return}editing=null;$('editor').close()};
window.addEventListener('pagehide',()=>{if(editing&&!busy)hdrDraftStore()});
function hdrMergeDraft(original,mine,remote){const keys=hdrChanged(original,mine),conflicts=keys.filter(k=>remote[k]!==original[k]&&remote[k]!==mine[k]);return {keys,conflicts,next:{...remote,...Object.fromEntries(keys.map(k=>[k,mine[k]]))}}}
$('editor-form').onsubmit=async e=>{
 e.preventDefault();if(!editing||busy)return;
 const ed=editing,mine=hdrDraftValues(),changes=hdrChanged(ed.original,mine);
 let photos=[];try{photos=hdrStreetPhotoInput?.readAll()||[]}catch(err){$('editor-status').textContent=err.message;return}
 if(!changes.length&&!photos.length){try{localStorage.removeItem(ed.key)}catch{}editing=null;$('editor').close();return}
 if(!hdrDraftStore(mine)&&!confirm('La sauvegarde locale est indisponible. Publier tout de même ?'))return;
 busy=true;hdrStreetPhotoInput?.lock(true);$('editor-save').disabled=true;$('editor-close').disabled=true;$('editor-x').disabled=true;$('editor-discard').disabled=true;
 $('editor-status').textContent='Vérification de la dernière version en ligne…';
 try{
  const fresh=await contrib({action:'lire',id:ed.id});
  const result=hdrMergeDraft(ed.original,mine,fresh.champs);
  if(result.conflicts.length){const details=result.conflicts.map(k=>{const title=EDIT_FIELDS[k]||'Secteurs associés';return title+'\nEn ligne : '+String(fresh.champs[k]||'(vide)').slice(0,350)+(String(fresh.champs[k]||'').length>350?'…':'')+'\nTon brouillon : '+String(mine[k]||'(vide)').slice(0,350)+(String(mine[k]||'').length>350?'…':'')}).join('\n\n');$('editor-status').textContent='Conflit de versions :\n'+result.conflicts.map(k=>(EDIT_FIELDS[k]||'Secteurs associés')+'\nVersion en ligne : '+String(fresh.champs[k]||'(vide)')+'\nTon brouillon : '+String(mine[k]||'(vide)')).join('\n\n');if(!confirm('La fiche a été modifiée depuis ton brouillon. Les champs suivants sont en conflit (extraits) :\n\n'+details+'\n\nUtiliser tes valeurs pour ces champs ? Les autres modifications en ligne seront conservées. Annuler conserve le brouillon.')){$('editor-status').textContent='Conflit : brouillon conservé. Compare les versions ci-dessous avant de réessayer.\n\n'+$('editor-status').textContent;return}}
  const same=Object.keys(result.next).every(k=>result.next[k]===fresh.champs[k]);
  // One award contribution per street anecdote, only if a formerly empty field was filled.
  const text=v=>String(v||'').trim();
  const addedAnecdote=result.keys.includes('ANECDOTES')&&!text(ed.original.ANECDOTES)&&!!text(mine.ANECDOTES)&&(!text(fresh.champs.ANECDOTES)||(ed.attempted&&text(fresh.champs.ANECDOTES)===text(mine.ANECDOTES)));
  if(!same){ed.attempted=true;hdrDraftStore(mine,true);$('editor-status').textContent='Publication en cours…';await contrib({action:'modifier',id:ed.id,revision:fresh.revision,champs:result.next,auteur:hdrProfile?.name||''});}
  // A retry after a lost response may find that the intended changes already exist.
  if(!same||ed.attempted){recordEdited(ed.id);if(addedAnecdote)hdrRecordAnecdote("street",ed.id);stats()}
  for(const [i,photo] of photos.entries()){$('editor-status').textContent='Publication de la photo '+(i+1)+' sur '+photos.length+'…';await publishPhoto({type_fiche:'RUE',id_fiche:ed.id,role_photo:'GALERIE'},photo.file,photo.meta,photo.id);photo.complete();}
  try{localStorage.removeItem(ed.key)}catch(e){console.warn('Brouillon confirmé mais nettoyage local impossible',e)}
  if(typeof result.next.SECTEURS==='string'){hdrApplySectors(ed.id,result.next.SECTEURS);refreshMap();render()}
  if(typeof hdrInfoUpdateStreet==='function')hdrInfoUpdateStreet(ed.id,result.next);editing=null;$('editor').close();if(selected?.id_rue===ed.id){loadFiche(selected,true);if(photos.length)hdrLoadStreetGallery(true)}
 }catch(err){const saved=hdrDraftStore(mine,ed.attempted);$('editor-status').textContent='Publication non confirmée : '+err.message+'. '+(saved?'Ton brouillon est conservé sur cet appareil. Réessaie ici ou rouvre la fiche plus tard.':'Stockage indisponible : copie tes modifications avant de fermer.')}
 finally{busy=false;hdrStreetPhotoInput?.lock(false);$('editor-save').disabled=false;$('editor-close').disabled=false;$('editor-x').disabled=false;$('editor-discard').disabled=false}
};

async function loadFicheMeta(r,current){const root=$('fiche-meta');try{const u=new URL(CONTRIB);u.searchParams.set('action','metadata');u.searchParams.set('id',r.id_rue);const res=await fetch(u,{cache:'no-store',credentials:'omit'});const d=await res.json();if(!current()||!d.success)return;root.textContent=d.auteur&&d.date?'Dernière modification par '+d.auteur+' · '+d.date:''}catch(e){if(current())root.textContent=''}}
