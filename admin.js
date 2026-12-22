const CONTRIB='https://script.google.com/macros/s/AKfycbyIvwelPYYoxsm_7poiKNl1SJUieiZO4gu6KTiPoAbNLd7J03X3AzzHS8vCPlNpsyp4ag/exec';
const EDIT_FIELDS={ORIGINE_NOM:'Origine du nom',HISTOIRE:'Histoire',ANECDOTES:'Anecdotes',DATE_CREATION:'Création et ouverture',ANCIENS_NOMS:'Anciens noms',LIEN_COMPLEMENTAIRE:'Lien complémentaire (HTTPS)'};
let editing=null,busy=false,editorRequest=0;
async function contrib(body){const c=new AbortController();const timer=setTimeout(()=>c.abort(),30000);try{const r=await fetch(CONTRIB,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(body),credentials:'omit',signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d.success)throw Error(d.erreur||'Requête refusée');return d}finally{clearTimeout(timer)}}

// A draft is private to this profile/device and street. Only an acknowledged
// publication, an identical confirmed server state, or an explicit discard clears it.
const hdrDraftKey=id=>'hdr-rue-draft-v1:'+String(hdrProfile?.id||'local')+':'+id;
function hdrDraftRead(key){try{const d=JSON.parse(localStorage.getItem(key)||'null');return d&&d.original&&d.champs&&typeof d.revision==='string'?d:null}catch{return null}}
function hdrUpdateDraftBadge(r=selected){$('edit-rue').textContent=r&&hdrDraftRead(hdrDraftKey(r.id_rue))?'Reprendre le brouillon':'Modifier la fiche'}
function hdrDraftValues(){const champs={...editing.original,...Object.fromEntries(new FormData($('editor-form')))};if(typeof editing.original.SECTEURS==='string')champs.SECTEURS=[...$('editor-form').querySelectorAll('.hdr-sector-editor input:checked')].map(x=>x.value).join('\n');return champs}
function hdrChanged(original,champs){return Object.keys(champs).filter(k=>champs[k]!==original[k])}
function hdrDraftStore(champs=hdrDraftValues(),attempted=editing?.attempted||false){
 if(!editing)return false;const key=editing.key;
 try{
  if(!hdrChanged(editing.original,champs).length&&!attempted){localStorage.removeItem(key);$('editor-discard').hidden=true;return true}
  localStorage.setItem(key,JSON.stringify({original:editing.original,champs,revision:editing.revision,attempted,date:new Date().toISOString()}));$('editor-discard').hidden=false;return true;
 }catch(e){$('editor-status').textContent='Stockage local indisponible : garde cette fenêtre ouverte et copie ton texte avant de fermer.';return false}
}
function hdrEditorFields(champs){const root=$('editor-fields');root.replaceChildren();for(const [k,label] of Object.entries(EDIT_FIELDS)){const l=document.createElement('label');l.textContent=label;const t=document.createElement(k==='LIEN_COMPLEMENTAIRE'?'input':'textarea');if(k==='LIEN_COMPLEMENTAIRE'){t.type='url';t.placeholder='https://…'}t.name=k;t.maxLength=12000;t.value=champs[k]||'';l.append(t);root.append(l)}
 if(typeof champs.SECTEURS==='string'){const field=document.createElement('fieldset');field.className='hdr-sector-editor';const legend=document.createElement('legend');legend.textContent='Secteurs associés';field.append(legend);const active=champs.SECTEURS.match(/S(?:0[1-9]|1[0-9]|20)/g)||[];for(let i=1;i<=20;i++){const code='S'+String(i).padStart(2,'0'),label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=code;input.checked=active.includes(code);label.append(input,document.createTextNode(i+(i===1?'er':'e')));field.append(label)}root.append(field)}
}
$('edit-rue').onclick=async()=>{
 if(!selected)return;const request=++editorRequest,r=selected,key=hdrDraftKey(r.id_rue);editing=null;$('editor-title').textContent=r.nom;$('editor-fields').replaceChildren();$('editor-status').textContent='Chargement…';$('editor-save').disabled=true;$('editor-discard').hidden=true;$('editor').showModal();
 const draft=hdrDraftRead(key);
 if(draft){editing={id:r.id_rue,key,revision:draft.revision,original:draft.original,attempted:!!draft.attempted};hdrEditorFields(draft.champs);$('editor-status').textContent='Brouillon local récupéré. Les modifications ne sont pas encore confirmées en ligne.';$('editor-discard').hidden=false;$('editor-save').disabled=false;return}
 try{const d=await contrib({action:'lire',id:r.id_rue});if(request!==editorRequest||!$('editor').open)return;editing={id:r.id_rue,key,revision:d.revision,original:d.champs,attempted:false};hdrEditorFields(d.champs);$('editor-status').textContent='';$('editor-save').disabled=false}catch(e){if(request===editorRequest&&$('editor').open)$('editor-status').textContent='Chargement impossible : '+e.message+'. Ferme puis réessaie.'}
};
const hdrAutoDraft=()=>{if(editing&&!busy&&hdrDraftStore())$('editor-status').textContent=$('editor-discard').hidden?'':'Brouillon enregistré sur cet appareil.'};
$('editor-fields').addEventListener('input',hdrAutoDraft);$('editor-fields').addEventListener('change',hdrAutoDraft);
$('editor-close').onclick=()=>{if(!busy){if(editing&&!hdrDraftStore()&&!confirm('Le brouillon local n’a pas pu être sauvegardé. Fermer quand même ?'))return;$('editor').close()}};
$('editor').addEventListener('cancel',e=>{if(busy||editing&&!hdrDraftStore()&&!confirm('Le brouillon local n’a pas pu être sauvegardé. Fermer quand même ?'))e.preventDefault()});
$('editor').addEventListener('close',()=>{editorRequest++;editing=null;hdrUpdateDraftBadge()});
$('editor-discard').onclick=()=>{if(!editing||busy||!confirm('Supprimer définitivement ce brouillon de cet appareil ?'))return;try{localStorage.removeItem(editing.key)}catch(e){$('editor-status').textContent='Impossible de supprimer le brouillon.';return}editing=null;$('editor').close()};
window.addEventListener('pagehide',()=>{if(editing&&!busy)hdrDraftStore()});
function hdrMergeDraft(original,mine,remote){const keys=hdrChanged(original,mine),conflicts=keys.filter(k=>remote[k]!==original[k]&&remote[k]!==mine[k]);return {keys,conflicts,next:{...remote,...Object.fromEntries(keys.map(k=>[k,mine[k]]))}}}
$('editor-form').onsubmit=async e=>{
 e.preventDefault();if(!editing||busy)return;
 const ed=editing,mine=hdrDraftValues(),changes=hdrChanged(ed.original,mine);
 if(!changes.length){try{localStorage.removeItem(ed.key)}catch{}editing=null;$('editor').close();return}
 if(!hdrDraftStore(mine)&&!confirm('La sauvegarde locale est indisponible. Publier tout de même ?'))return;
 if(!confirm('Publier ces modifications pour tous les utilisateurs ?'))return;
 busy=true;$('editor-save').disabled=true;$('editor-close').disabled=true;$('editor-discard').disabled=true;
 $('editor-status').textContent='Vérification de la dernière version en ligne…';
 try{
  const fresh=await contrib({action:'lire',id:ed.id});
  const result=hdrMergeDraft(ed.original,mine,fresh.champs);
  if(result.conflicts.length){const details=result.conflicts.map(k=>{const title=EDIT_FIELDS[k]||'Secteurs associés';return title+'\nEn ligne : '+String(fresh.champs[k]||'(vide)').slice(0,350)+(String(fresh.champs[k]||'').length>350?'…':'')+'\nTon brouillon : '+String(mine[k]||'(vide)').slice(0,350)+(String(mine[k]||'').length>350?'…':'')}).join('\n\n');$('editor-status').textContent='Conflit de versions :\n'+result.conflicts.map(k=>(EDIT_FIELDS[k]||'Secteurs associés')+'\nVersion en ligne : '+String(fresh.champs[k]||'(vide)')+'\nTon brouillon : '+String(mine[k]||'(vide)')).join('\n\n');if(!confirm('La fiche a été modifiée depuis ton brouillon. Les champs suivants sont en conflit (extraits) :\n\n'+details+'\n\nUtiliser tes valeurs pour ces champs ? Les autres modifications en ligne seront conservées. Annuler conserve le brouillon.')){$('editor-status').textContent='Conflit : brouillon conservé. Compare les versions ci-dessous avant de réessayer.\n\n'+$('editor-status').textContent;return}}
  const same=Object.keys(result.next).every(k=>result.next[k]===fresh.champs[k]);
  if(!same){ed.attempted=true;hdrDraftStore(mine,true);$('editor-status').textContent='Publication en cours…';await contrib({action:'modifier',id:ed.id,revision:fresh.revision,champs:result.next,auteur:hdrProfile?.name||''});}
  // A retry after a lost response may find that the intended changes already exist.
  if(!same||ed.attempted){recordEdited(ed.id);stats()}
  try{localStorage.removeItem(ed.key)}catch(e){console.warn('Brouillon confirmé mais nettoyage local impossible',e)}
  if(typeof result.next.SECTEURS==='string'){hdrApplySectors(ed.id,result.next.SECTEURS);refreshMap();render()}
  editing=null;$('editor').close();if(selected?.id_rue===ed.id)loadFiche(selected)
 }catch(err){const saved=hdrDraftStore(mine,ed.attempted);$('editor-status').textContent='Publication non confirmée : '+err.message+'. '+(saved?'Ton brouillon est conservé sur cet appareil. Réessaie ici ou rouvre la fiche plus tard.':'Stockage indisponible : copie tes modifications avant de fermer.')}
 finally{busy=false;$('editor-save').disabled=false;$('editor-close').disabled=false;$('editor-discard').disabled=false}
};

async function loadFicheMeta(r,current){const root=$('fiche-meta');try{const u=new URL(CONTRIB);u.searchParams.set('action','metadata');u.searchParams.set('id',r.id_rue);const res=await fetch(u,{cache:'no-store',credentials:'omit'});const d=await res.json();if(!current()||!d.success)return;if(d.lien){const url=new URL(d.lien);if(url.protocol==='https:'){const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent='En savoir plus';$('history').append(a)}}root.textContent=d.auteur&&d.date?'Dernière modification par '+d.auteur+' · '+d.date:''}catch(e){if(current())root.textContent=''}}
