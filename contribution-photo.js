// Photo optionnelle : mêmes composants, métadonnées et droits que le formulaire POI.
// Aucun champ nommé : ne peut pas se mêler aux champs texte transmis à l'API.
function hdrMakeContributionPhoto(root){
 root.replaceChildren();
 const card=document.createElement('div');card.className='hdr-contribution-photo';
 const title=document.createElement('h3');title.textContent='Photo ou illustration';
 const fileLabel=document.createElement('label'),file=document.createElement('input');file.type='file';file.accept='image/*';fileLabel.textContent='Ajouter une photographie (facultatif)';fileLabel.append(file);
 const meta=document.createElement('fieldset');meta.className='hdr-contribution-photo-meta';meta.hidden=true;meta.disabled=true;
 function field(label,max,required=false){const wrap=document.createElement('label'),span=document.createElement('span'),input=document.createElement('input');span.textContent=label;input.type='text';input.maxLength=max;input.required=required;wrap.append(span,input);meta.append(wrap);return input}
 const legende=field('Légende',1000),source=field('Source (facultative)',500),licence=field('Licence ou autorisation',200,true);
 const own=document.createElement('button');own.type='button';own.className='hdr-photo-own';own.textContent='Photo personnelle';
 const rightsLabel=document.createElement('label'),rights=document.createElement('input'),rightsText=document.createElement('span');rights.type='checkbox';rights.required=true;rightsLabel.className='hdr-photo-rights';rightsText.textContent='Je confirme disposer des droits de publication.';rightsLabel.append(rights,rightsText);meta.append(own,rightsLabel);
 let id=null;
 own.onclick=()=>{source.value='Photo personnelle';licence.value='Photo personnelle — publication autorisée';rights.checked=false};
 file.addEventListener('change',()=>{meta.hidden=meta.disabled=!file.files[0];legende.value=source.value=licence.value='';rights.checked=false;id=null});
 card.append(title,fileLabel,meta);root.append(card);root.hidden=false;
 return {
  selected:()=>!!file.files[0],
  read(){if(!file.files[0])return null;if(!rights.checked||!licence.value.trim())throw Error('Renseigne la licence et confirme les droits de publication.');return {file:file.files[0],meta:{legende:legende.value.trim(),source:source.value.trim(),licence:licence.value.trim()},id:id||(id=crypto.randomUUID())}},
  lock(value){file.disabled=value;meta.disabled=value||!file.files[0]},
  complete(){file.value='';meta.hidden=meta.disabled=true;id=null;rights.checked=false},
 };
}
