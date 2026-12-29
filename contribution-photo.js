// Photo optionnelle : mêmes composants, métadonnées et droits que le formulaire POI.
// Aucun champ nommé : ne peut pas se mêler aux champs texte transmis à l'API.
function hdrMakeContributionPhoto(root,options={}){
 root.replaceChildren();
 const card=document.createElement('div');card.className='hdr-contribution-photo';
 const title=document.createElement('h3');title.textContent=options.title||'Photo ou illustration';
 const fileLabel=document.createElement('label'),file=document.createElement('input');file.type='file';file.accept='image/*';fileLabel.textContent=options.label||'Ajouter une photographie (facultatif)';fileLabel.append(file);
 const meta=document.createElement('fieldset');meta.className='hdr-contribution-photo-meta';meta.hidden=true;meta.disabled=true;
 function field(label,max,required=false){const wrap=document.createElement('label'),span=document.createElement('span'),input=document.createElement('input');span.textContent=label;input.type='text';input.maxLength=max;input.required=required;wrap.append(span,input);meta.append(wrap);return input}
 const legende=field('Légende',1000),source=field('Source (facultative)',500),licence=field('Licence ou autorisation',200,true);
 const own=document.createElement('button');own.type='button';own.className='hdr-photo-own';own.textContent='Photo personnelle';
 const rightsLabel=document.createElement('label'),rights=document.createElement('input'),rightsText=document.createElement('span');rights.type='checkbox';rights.required=true;rightsLabel.className='hdr-photo-rights';rightsText.textContent='Je confirme disposer des droits de publication.';rightsLabel.append(rights,rightsText);meta.append(own,rightsLabel);
 let id=null;
 own.onclick=()=>{source.value='Photo personnelle';licence.value='Photo personnelle — publication autorisée';rights.checked=false};
 file.addEventListener('change',()=>{meta.hidden=meta.disabled=!file.files[0];legende.value=source.value=licence.value='';rights.checked=false;id=null;options.onChange?.()});
 card.append(title,fileLabel,meta);root.append(card);root.hidden=false;
 return {
  selected:()=>!!file.files[0],
  read(){if(!file.files[0])return null;if(!rights.checked||!licence.value.trim())throw Error('Renseigne la licence et confirme les droits de publication.');return {file:file.files[0],meta:{legende:legende.value.trim(),source:source.value.trim(),licence:licence.value.trim()},id:id||(id=crypto.randomUUID())}},
  lock(value){file.disabled=value;meta.disabled=value||!file.files[0]},
  complete(){file.value='';meta.hidden=meta.disabled=true;id=null;rights.checked=false;options.onChange?.()},
 };
}

// V1.12.5 — liste de photos optionnelles. Chaque image dispose de ses propres
// droits, métadonnées et identifiant d'import stable jusqu'à confirmation.
function hdrMakeContributionPhotos(root,{initial=true,canAdd=()=>true,onChange=()=>{}}={}){
 root.replaceChildren();
 const list=document.createElement('div'),add=document.createElement('button');
 list.className='hdr-multi-photo-list';add.className='hdr-photo-add-more';add.type='button';
 add.textContent='＋ Ajouter une photographie supplémentaire';
 let slots=[],locked=false;
 function update(){
  add.hidden=!(canAdd()&&(slots.length?slots.at(-1).photo.selected():!initial));
  add.disabled=locked;
  for(const s of slots){s.remove.disabled=locked;s.remove.hidden=initial&&slots.length===1&&!s.photo.selected()}
  onChange(slots.some(s=>s.photo.selected()));
 }
 function createSlot(){
  const item=document.createElement('div'),content=document.createElement('div'),remove=document.createElement('button');
  item.className='hdr-multi-photo-slot';remove.type='button';remove.className='hdr-photo-remove';
  remove.textContent='Retirer cette photographie';
  const slot={item,remove,photo:hdrMakeContributionPhoto(content,{title:slots.length||!initial?'Photographie supplémentaire':'Photo ou illustration',onChange:update})};
  remove.onclick=()=>{if(!locked)drop(slot)};
  item.append(content,remove);list.append(item);slots.push(slot);update();
 }
 function drop(slot){
  slot.item.remove();slots=slots.filter(s=>s!==slot);
  if(initial&&!slots.length&&!locked)createSlot();update();
 }
 add.onclick=()=>{if(!locked&&!add.hidden)createSlot()};
 root.append(list,add);root.hidden=false;
 if(initial)createSlot();update();
 return {
  selected:()=>slots.some(s=>s.photo.selected()),
  readAll(){return slots.map(s=>{const p=s.photo.read();return p?{...p,complete:()=>drop(s)}:null}).filter(Boolean)},
  lock(value){locked=value;for(const s of slots)s.photo.lock(value);if(!value&&initial&&!slots.length)createSlot();update()},
  update,
 };
}
