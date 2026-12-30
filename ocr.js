'use strict';
// OCR-only image transformations. The source canvas is never modified.
function ocrCanvas(rect,scale=1,enhance=false){
 const out=document.createElement('canvas');
 out.width=Math.max(1,Math.round(rect.w*scale));out.height=Math.max(1,Math.round(rect.h*scale));
 const c=out.getContext('2d',{willReadFrequently:enhance});c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
 c.drawImage(source,rect.x,rect.y,rect.w,rect.h,0,0,out.width,out.height);
 if(enhance){
  const data=c.getImageData(0,0,out.width,out.height),a=data.data,hist=new Uint32Array(256);
  for(let k=0;k<a.length;k+=4){let v=Math.round(a[k]*.2126+a[k+1]*.7152+a[k+2]*.0722);hist[v]++}
  const total=out.width*out.height;let lo=0,hi=255,mid=0,s=0;
  for(let i=0;i<256;i++){s+=hist[i];if(s>=total*.01){lo=i;break}}
  s=0;for(let i=255;i>=0;i--){s+=hist[i];if(s>=total*.01){hi=i;break}}
  s=0;for(let i=0;i<256;i++){s+=hist[i];if(s>=total*.5){mid=i;break}}
  // Contrast stretch, and invert predominantly dark crops for OCR only.
  const invert=mid<128,range=Math.max(20,hi-lo);
  for(let k=0;k<a.length;k+=4){let v=clamp(Math.round(((a[k]*.2126+a[k+1]*.7152+a[k+2]*.0722)-lo)*255/range),0,255);if(invert)v=255-v;a[k]=a[k+1]=a[k+2]=v;a[k+3]=255}
  c.putImageData(data,0,0);
 }
 return out;
}
function toOCRBlob(c){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Unable to encode image for OCR')),'image/png'))}
async function runOCRPass(rect,scale,layout='sparse',enhance=false,pass='native'){
 const c=scale===1&&!enhance&&rect.x===0&&rect.y===0&&rect.w===source.width&&rect.h===source.height?source:ocrCanvas(rect,scale,enhance);
 const gen=generation,blob=await toOCRBlob(c),bytes=new Uint8Array(await blob.arrayBuffer());
 const data=await BrowserOCR.recognize(bytes,layout,m=>{
   if(gen!==generation)return;
   const phase=m.status==='recognizing text'?(pass==='native'?'Detecting text':pass==='refined'?'Refining small text':pass==='dark'?'Checking dark-background text':'Scanning selected area'):'Loading local OCR engine';
   status(phase+' · '+Math.round((m.progress||0)*100)+'%');
 });
 const sx=c.width/rect.w,sy=c.height/rect.h;
 const out=(data.words||[]).map(w=>{
   const x=clamp(Math.floor(rect.x+w.x/sx),0,source.width-1),y=clamp(Math.floor(rect.y+w.y/sy),0,source.height-1);
   const right=clamp(Math.ceil(rect.x+(w.x+w.w)/sx),x+1,source.width),bottom=clamp(Math.ceil(rect.y+(w.y+w.h)/sy),y+1,source.height);
   return {...w,text:String(w.text||'').trim(),x,y,w:right-x,h:bottom-y,confidence:Number(w.confidence)||0,line:pass+':'+w.line,pass};
 }).filter(w=>w.text&&w.w>0&&w.h>0&&w.text.length<300);
 return {engine:data.engine,words:out};
}
function overlapRatio(a,b){
 const x=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)),y=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
 if(!x||!y||y/Math.min(a.h,b.h)<.5)return 0;
 return x*y/Math.min(a.w*a.h,b.w*b.h);
}
function ocrWordScore(w){
 return (Number(w.confidence)||0)+(w.pass!=='native'&&w.h<=18?4:0)-(!/[\p{L}\p{N}]/u.test(w.text)?3:0);
}
function mergeOCR(base,alt,locked=new Set()){
 let result=base.map(w=>({...w}));
 const candidates=alt.filter(w=>w.confidence>=28||(/\d/.test(w.text)&&w.confidence>=12));
 // Replace an incorrectly merged word with separately recognized tokens
 // if the refined pass covers most of its width and is sufficiently certain.
 for(const prev of [...result]){
  if(locked.has(prev.id))continue;
  const parts=candidates.filter(w=>overlapRatio(prev,w)>.65&&w.w<prev.w*.85&&w.x+w.w/2>=prev.x&&w.x+w.w/2<=prev.x+prev.w).sort((a,b)=>a.x-b.x);
  if(parts.length<2)continue;
  const span=parts.at(-1).x+parts.at(-1).w-parts[0].x,mean=parts.reduce((s,w)=>s+w.confidence,0)/parts.length;
  if(span>=prev.w*.62&&mean>=Math.max(35,prev.confidence-15)&&parts.every((w,i)=>!i||overlapRatio(w,parts[i-1])<.25)){
   result=result.filter(w=>w!==prev);
  }
 }
 for(const next of candidates){
   const matches=result.filter(w=>overlapRatio(w,next)>.52);
   if(matches.some(w=>locked.has(w.id)))continue;
   if(matches.length>1)continue;
   if(matches.length===0){result.push({...next});continue}
   const prev=matches[0],index=result.indexOf(prev);
   // Keep existing editable IDs across re-scans. Favor refined text when
   // confidence improves or a small word's original recognition agrees.
   if(ocrWordScore(next)>ocrWordScore(prev)+1||(next.text===prev.text&&next.pass!=='native'&&prev.pass==='native'&&next.confidence>=prev.confidence-5)){
    result[index]={...next,id:prev.id};
   }
 }
 return result;
}
function assignReadingLines(ws){
 const sorted=ws.slice().sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2)||a.x-b.x),rows=[];
 for(const w of sorted){
  const center=w.y+w.h/2;let best=null,bestDist=Infinity;
  for(const row of rows){
   const vertical=Math.min(w.y+w.h,row.bottom)-Math.max(w.y,row.top),distance=Math.abs(center-row.center);
   if(vertical>=Math.min(w.h,row.height)*.48&&distance<=Math.max(w.h,row.height)*.55&&distance<bestDist){best=row;bestDist=distance}
  }
  if(!best){rows.push({items:[w],top:w.y,bottom:w.y+w.h,center,height:w.h});continue}
  best.items.push(w);const n=best.items.length;best.center=(best.center*(n-1)+center)/n;best.height=(best.height*(n-1)+w.h)/n;best.top=Math.min(best.top,w.y);best.bottom=Math.max(best.bottom,w.y+w.h);
 }
 rows.sort((a,b)=>a.center-b.center);
 return rows.flatMap((row,i)=>row.items.sort((a,b)=>a.x-b.x).map(w=>({...w,line:'row'+i})));
}
function mostlyDark(rect){
 const thumb=ocrCanvas(rect,Math.min(1,64/Math.max(rect.w,rect.h)),false),c=thumb.getContext('2d'),a=c.getImageData(0,0,thumb.width,thumb.height).data;let n=0;
 for(let i=0;i<a.length;i+=4)if(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2]<105)n++;return n/(a.length/4)>.62;
}
async function detectText(run){
 const rect={x:0,y:0,w:source.width,h:source.height};
 const first=await runOCRPass(rect,1,'sparse',false,'native');
 if(run!==generation)return null;
 let merged=first.words,engine=first.engine,notes='';
 if($('precisionOCR').checked){
  const pixels=rect.w*rect.h,scale=Math.min(pixels<600000?3:2,Math.sqrt(10000000/pixels));
  if(scale>=1.3){
   status('Refining small text at '+scale.toFixed(1)+'× resolution…');
   try{const fine=await runOCRPass(rect,scale,'sparse',false,'refined');if(run!==generation)return null;merged=mergeOCR(merged,fine.words);notes=' · precision OCR'}
   catch(err){notes=' · small-text refinement unavailable'}
   if(mostlyDark(rect)){
    status('Checking tiny text on the dark background…');
    try{const contrast=await runOCRPass(rect,Math.min(scale,Math.max(1.4,Math.sqrt(5000000/pixels))),'sparse',true,'dark');if(run!==generation)return null;merged=mergeOCR(merged,contrast.words);notes=' · precision OCR + dark contrast'}catch{}
   }
  }else notes=' · use Scan small text for detailed regions';
 }
 const result=assignReadingLines(merged).map((w,i)=>({...w,id:'w'+i}));
 return {engine,words:result,notes};
}
async function scanSmallArea(rect){
 if(scanning||$('stage').hidden)return;
 if(rect.w*rect.h>2500000){status('Select a smaller text area for precision scanning.');return}
 if(rect.w<4||rect.h<4){status('Drag a rectangle around the small text.');return}
 const run=generation;scanning=true;render();status('Detecting small text in selected area…');
 try{
  const scale=Math.min(5,Math.max(2,Math.sqrt(1500000/(rect.w*rect.h))));
  const layout=rect.h<55&&rect.w>rect.h*3?'line':'block';
  const a=await runOCRPass(rect,scale,layout,false,'area');
  if(run!==generation)return;
  let found=a.words;
  try{const b=await runOCRPass(rect,scale,layout==='line'?'block':layout,true,'contrast');if(run!==generation)return;found=mergeOCR(found,b.words)}catch{}
  if(!found.length){status('No text detected. Try a tighter selection, or use Manual select.');return}
  const locked=new Set(edits.map(e=>e.id)),prior=words.length;
  let seq=0;const timestamp=Date.now();
  words=assignReadingLines(mergeOCR(words,found,locked)).map(w=>({...w,id:w.id||'s'+timestamp+'-'+seq++}));
  lines=expandGroups(words);fitCache.clear();glyphCache=null;changeMode('words');drawBoxes();updateResults();
  status(found.length+' words recognized in area'+(words.length>prior?' · '+(words.length-prior)+' new regions':' · existing regions refined'));
 }catch(err){if(run===generation)status('Small-text scan failed: '+err.message+' · try Manual select')}
 finally{if(run===generation){scanning=false;render()}}
}
