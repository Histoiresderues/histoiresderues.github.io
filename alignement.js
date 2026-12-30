// Comparaison : coordonnées exprimées en largeur de cadrage 4:3 (1 × .75).
const hdrAlignIdentity=()=>({x:0,y:0,scale:1,angle:0});
function hdrValidAlignment(a){return !!a&&[a.x,a.y,a.scale,a.angle].every(Number.isFinite)&&Math.abs(a.x)<=2&&Math.abs(a.y)<=2&&a.scale>=.3&&a.scale<=3&&Math.abs(a.angle)<=60}
function hdrPairAlignment(before,after,a){return a?.v===1&&a.before===before.id_photo&&a.after===after.id_photo&&hdrValidAlignment(a)?a:hdrAlignIdentity()}
function hdrAlignMap(p,a,inverse=false){
 const r=a.angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
 if(inverse){const x=(p.x-.5-a.x)/a.scale,y=(p.y-.375-a.y)/a.scale;return {x:.5+c*x+s*y,y:.375-s*x+c*y}}
 const x=(p.x-.5)*a.scale,y=(p.y-.375)*a.scale;return {x:.5+a.x+c*x-s*y,y:.375+a.y+s*x+c*y}
}
function hdrAlignCrop(a){
 // Find the largest common 4:3 crop. Verify all four corners in both images.
 let best=null;
 const valid=(x,y,w)=>{
  if(x-w/2<-.00001||x+w/2>1.00001||y-w*.375<-.00001||y+w*.375>.75001)return false;
  return [-1,1].every(dx=>[-1,1].every(dy=>{const p=hdrAlignMap({x:x+dx*w/2,y:y+dy*w*.375},a,true);return p.x>=-.00001&&p.x<=1.00001&&p.y>=-.00001&&p.y<=.75001}));
 };
 for(let i=1;i<=19;i++)for(let j=1;j<=15;j++){
  const x=i/20,y=j*.75/16;let lo=0,hi=1;
  for(let k=0;k<12;k++){const m=(lo+hi)/2;if(valid(x,y,m))lo=m;else hi=m}
  if(!best||lo>best.w+1e-5||Math.abs(lo-best.w)<1e-5&&Math.hypot(x-.5,y-.375)<Math.hypot(best.x-.5,best.y-.375))best={x,y,w:lo}
 }
 return best&&best.w>=.25?best:null
}
function hdrAlignFromPairs(old,modern){
 if(old.length!==2||modern.length!==2)return null;
 const u={x:modern[1].x-modern[0].x,y:modern[1].y-modern[0].y},v={x:old[1].x-old[0].x,y:old[1].y-old[0].y};
 const d=Math.hypot(u.x,u.y);if(d<.045||Math.hypot(v.x,v.y)<.045)return null;
 const scale=Math.hypot(v.x,v.y)/d,angle=(Math.atan2(v.y,v.x)-Math.atan2(u.y,u.x))*180/Math.PI;
 const a={x:0,y:0,scale,angle:((angle+540)%360)-180},p=hdrAlignMap(modern[0],a);
 a.x=old[0].x-p.x;a.y=old[0].y-p.y;
 return hdrValidAlignment(a)&&hdrAlignCrop(a)?a:null
}
function hdrComparisonStage(before,after,alignment){
 const stage=document.createElement('div');stage.className='compare-stage hdr-v128-compare';
 const old=new Image(),now=new Image(),clip=document.createElement('div'),line=document.createElement('div'),slider=document.createElement('input');
 old.alt='Autrefois';now.alt='Aujourd’hui';old.referrerPolicy=now.referrerPolicy='no-referrer';old.loading=now.loading='lazy';old.src=safePhoto(before.url);now.src=safePhoto(after.url);
 clip.className='hdr-compare-clip';clip.append(now);line.className='compare-line';line.setAttribute('aria-hidden','true');
 slider.type='range';slider.min='0';slider.max='100';slider.value='50';slider.setAttribute('aria-label','Part visible de la photographie actuelle');
 function split(){clip.style.clipPath='inset(0 '+(100-Number(slider.value))+'% 0 0)';line.style.left=slider.value+'%'}
 slider.oninput=split;stage.append(old,clip,line,slider);split();
 function apply(a){
  const valid=hdrValidAlignment(a),crop=valid&&hdrAlignCrop(a);if(!crop)return false;
  const z=1/crop.w,dx=(.5-crop.x)*z,dy=(.375-crop.y)*z;
  old.style.transform='translate('+dx*100+'%, '+dy/.75*100+'%) scale('+z+')';
  now.style.transform='translate('+(dx+a.x*z)*100+'%, '+(dy+a.y*z)/.75*100+'%) rotate('+a.angle+'deg) scale('+z*a.scale+')';
  return true
 }
 apply(alignment||hdrAlignIdentity())||apply(hdrAlignIdentity());return {stage,apply}
}
// Local feature matching: gradient descriptors, mutual ratio matching, robust
// two-point similarity hypotheses. Low-confidence matches are never auto-saved.
function hdrAlignFeatures(gray,w,h){
 const gx=new Float32Array(w*h),gy=new Float32Array(w*h),mag=new Float32Array(w*h);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;gx[i]=(gray[i+1]-gray[i-1])/2;gy[i]=(gray[i+w]-gray[i-w])/2;mag[i]=Math.hypot(gx[i],gy[i])}
 const cand=[];
 for(let y=20;y<h-20;y+=2)for(let x=20;x<w-20;x+=2){
  let xx=0,yy=0,xy=0;for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){const i=(y+j)*w+x+k;xx+=gx[i]*gx[i];yy+=gy[i]*gy[i];xy+=gx[i]*gy[i]}
  const score=Math.min(xx,yy)-Math.abs(xy)*.8;if(score>160)cand.push({x,y,score})
 }
 cand.sort((a,b)=>b.score-a.score);const out=[];
 for(const p of cand){if(out.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<9))continue;
  const features=[];
  for(const radius of [10,16,20]){
   const hist=new Float32Array(4*4*8);
   for(let j=-radius;j<radius;j++)for(let k=-radius;k<radius;k++){
    const i=(p.y+j)*w+p.x+k,bin=Math.floor((Math.atan2(gy[i],gx[i])+Math.PI)*8/(2*Math.PI))%8,cell=Math.floor((j+radius)*4/(radius*2))*4+Math.floor((k+radius)*4/(radius*2));
    hist[cell*8+bin]+=mag[i]
   }
   let n=Math.hypot(...hist);if(n>0){for(let i=0;i<hist.length;i++)hist[i]=Math.min(.25,hist[i]/n);n=Math.hypot(...hist);if(n)for(let i=0;i<hist.length;i++)hist[i]/=n;features.push(hist)}
  }
  if(features.length)out.push({x:p.x/w,y:p.y/w,px:p.x,py:p.y,features});if(out.length>=200)break;
 }return out
}
function hdrAlignDesc(a,b){
 let best=Infinity;
 for(const i of a.features)for(const j of b.features){let d=0;for(let k=0;k<i.length;k++){const e=i[k]-j[k];d+=e*e}best=Math.min(best,d)}
 return best
}
function hdrAlignMatch(a,b){
 const closest=(p,list)=>{let one=Infinity,two=Infinity,index=-1;for(let i=0;i<list.length;i++){const d=hdrAlignDesc(p,list[i]);if(d<one){two=one;one=d;index=i}else if(d<two)two=d}return one<.68*two&&one<.7?index:-1};
 const rev=b.map(p=>closest(p,a)),pairs=[];
 a.forEach((p,i)=>{const j=closest(p,b);if(j>=0&&rev[j]===i)pairs.push({old:p,modern:b[j]})});
 if(pairs.length<6)return null;
 let best=null;
 for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++){
  const x=pairs[i],y=pairs[j];
  if(Math.hypot(x.modern.x-y.modern.x,x.modern.y-y.modern.y)<.12)continue;
  // Do not calculate cropping for every RANSAC hypothesis.
  const u={x:y.modern.x-x.modern.x,y:y.modern.y-x.modern.y},v={x:y.old.x-x.old.x,y:y.old.y-x.old.y};
  const scale=Math.hypot(v.x,v.y)/Math.hypot(u.x,u.y),angle=((Math.atan2(v.y,v.x)-Math.atan2(u.y,u.x))*180/Math.PI+540)%360-180;
  const m={x:0,y:0,scale,angle},z=hdrAlignMap(x.modern,m);m.x=x.old.x-z.x;m.y=x.old.y-z.y;if(!hdrValidAlignment(m))continue;
  const inliers=pairs.filter(p=>{const q=hdrAlignMap(p.modern,m);return Math.hypot(q.x-p.old.x,q.y-p.old.y)<.023});
  if(!best||inliers.length>best.inliers.length)best={m,inliers};
 }
 if(!best||best.inliers.length<6||best.inliers.length<pairs.length*.4||!hdrAlignCrop(best.m))return null;
 const spread=Math.max(...best.inliers.map(p=>p.old.x))-Math.min(...best.inliers.map(p=>p.old.x))+Math.max(...best.inliers.map(p=>p.old.y))-Math.min(...best.inliers.map(p=>p.old.y));
 return spread>.22?best:null
}
async function hdrAlignPixels(url,file){
 const object=file?URL.createObjectURL(file):null;
 try{
  const img=new Image();if(!file)img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.src=object||url;
  let timeout;try{await Promise.race([img.decode(),new Promise((_,no)=>timeout=setTimeout(()=>no(Error('Image inaccessible')),10000))])}finally{clearTimeout(timeout)}
  const w=320,h=240,c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true}),scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
  ctx.drawImage(img,(w-img.naturalWidth*scale)/2,(h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);const rgba=ctx.getImageData(0,0,w,h).data,gray=new Float32Array(w*h);
  for(let i=0;i<gray.length;i++)gray[i]=rgba[4*i]*.299+rgba[4*i+1]*.587+rgba[4*i+2]*.114;
  return hdrAlignFeatures(gray,w,h)
 }finally{if(object)URL.revokeObjectURL(object)}
}
let hdrAlignSession=0;
function hdrOpenAlignment(point,before,after,onRefresh){
 const dlg=$('hdr-align-dialog'),status=$('hdr-align-status'),preview=$('hdr-align-preview'),old=$('hdr-align-old'),now=$('hdr-align-new');
 const seq=++hdrAlignSession;let a={...hdrPairAlignment(before,after,point.alignment)},points=[[],[]],busy=false;
 const view=hdrComparisonStage(before,after,a);preview.replaceChildren(view.stage);$('hdr-align-old-local').value=$('hdr-align-new-local').value='';
 function message(t){status.textContent=t}
 function draw(){
  [old,now].forEach((root,i)=>{
   root.replaceChildren();const image=new Image();image.src=safePhoto((i?after:before).url);image.alt=i?'Aujourd’hui':'Autrefois';root.append(image);
   for(const [j,p] of points[i].entries()){const pin=document.createElement('span');pin.className='hdr-align-pin';pin.style.left=p.x*100+'%';pin.style.top=p.y/.75*100+'%';pin.textContent=j+1;root.append(pin)}
  })
 }
 function sync(){
  for(const k of ['x','y','scale','angle'])$('hdr-align-'+k).value=a[k];
  $('hdr-align-save').disabled=busy||!view.apply(a);
 }
 [old,now].forEach((root,i)=>root.onclick=e=>{
  if(busy)return;
  const r=root.getBoundingClientRect();if(points[i].length===2)points[i]=[];
  points[i].push({x:(e.clientX-r.left)/r.width,y:.75*(e.clientY-r.top)/r.height});draw();
  if(points.every(p=>p.length===2)){const result=hdrAlignFromPairs(...points);if(result){a=result;sync();message('Repères alignés. Affine le résultat si besoin.')}else message('Choisis deux repères plus éloignés et présents sur les deux images.')}
 });
 for(const k of ['x','y','scale','angle'])$('hdr-align-'+k).oninput=e=>{a={...a,[k]:Number(e.target.value)};sync();message($('hdr-align-save').disabled?'Recadrage commun insuffisant. Réduis le décalage.':'')};
 $('hdr-align-clear').onclick=()=>{points=[[],[]];draw();a=hdrAlignIdentity();sync();message('Réglages réinitialisés.')};
 $('hdr-align-auto').onclick=async()=>{
  if(busy)return;busy=true;$('hdr-align-auto').disabled=true;sync();message('Recherche de repères communs…');
  try{
   const [x,y]=await Promise.all([hdrAlignPixels(safePhoto(before.url),$('hdr-align-old-local').files[0]),hdrAlignPixels(safePhoto(after.url),$('hdr-align-new-local').files[0])]);
   await new Promise(ok=>setTimeout(ok,20));if(seq!==hdrAlignSession||!dlg.open)return;
   const result=hdrAlignMatch(x,y);
   if(result){a=result.m;message('Alignement proposé : '+result.inliers.length+' repères cohérents. Vérifie le résultat avant de l’enregistrer.')}
   else message('Pas assez de repères fiables. Sélectionne deux points identiques sur chaque image.');
  }catch(e){if(seq===hdrAlignSession&&dlg.open)message('Analyse automatique inaccessible sur ces images. Tu peux sélectionner les fichiers originaux ci-dessous pour l’analyse locale, ou utiliser les repères manuels.')}
  finally{if(seq===hdrAlignSession&&dlg.open){busy=false;$('hdr-align-auto').disabled=false;sync()}}
 };
 $('hdr-align-save').onclick=async()=>{
  if(busy||!hdrValidAlignment(a)||!hdrAlignCrop(a))return;busy=true;sync();$('hdr-align-auto').disabled=true;message('Enregistrement…');
  const alignment={v:1,before:before.id_photo,after:after.id_photo,x:a.x,y:a.y,scale:a.scale,angle:a.angle};
  try{
   await contrib({action:'modifier_point',id:point.id,...identity(),alignement_photos:alignment});
   point.alignment=alignment;const p=sharedPois.find(p=>p.id===point.id);if(p)p.alignment=alignment;
   busy=false;dlg.close();await onRefresh();
  }catch(e){if(seq===hdrAlignSession&&dlg.open)message('Enregistrement non confirmé : '+e.message)}
  finally{if(seq===hdrAlignSession){busy=false;$('hdr-align-auto').disabled=false;if(dlg.open)sync()}}
 };
 $('hdr-align-close').onclick=()=>{if(!busy)dlg.close()};dlg.oncancel=e=>{if(busy)e.preventDefault()};
 dlg.onclose=()=>{hdrAlignSession++};
 $('hdr-align-auto').disabled=false;draw();sync();message('Choisis deux repères identiques, dans le même ordre, sur chaque image.');if(!dlg.open)dlg.showModal();dlg.scrollTop=0
}
