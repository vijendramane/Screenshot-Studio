'use strict';
const $=id=>document.getElementById(id),view=$('preview'),ctx=view.getContext('2d'),source=document.createElement('canvas'),sctx=source.getContext('2d',{willReadFrequently:true}),scratch=document.createElement('canvas'),sc=scratch.getContext('2d',{willReadFrequently:true});
const fonts=['Inter','Roboto','Open Sans','Lato','Arial','Helvetica','Verdana','Tahoma','Georgia','Times New Roman','Courier New','system-ui'];
const autoFonts=['Inter','Roboto','Open Sans','Lato','Arial','system-ui'];
const serifFonts=['Georgia','Times New Roman','Courier New'];
let fitCache=new Map(), glyphCache=null;
let compareOriginal=false,stylePicking=false,customFonts=[],scanning=false;
const formFields=['replacement','font','size','weight','spacing','shift','color','fitWidth','reconstruct'];
let words=[],lines=[],edits=[],undo=[],redo=[],draft=null,selected=null,mode='words',zoom=1,autoZoom=true,imageName='screenshot',generation=0,drawStart=null,dragBox=null;
function status(t){$('status').textContent=t}
function fontString(f,w,z){return w+' '+z+'px '+(f==='system-ui'?'system-ui, sans-serif':'"'+f+'", '+(serifFonts.includes(f)?'serif':'Arial, sans-serif'))}
function clamp(n,a,b){return Math.max(a,Math.min(b,n))}
function median(a){a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)]??255}
function hex(c){return '#'+c.map(n=>Math.round(clamp(n,0,255)).toString(16).padStart(2,'0')).join('')}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
function dist(a,b){return Math.sqrt(a.reduce((v,n,i)=>v+(n-b[i])**2,0))}
function clone(x){return JSON.parse(JSON.stringify(x))}
function setFont(c,f,w,z){c.font=fontString(f,w,z);c.textBaseline='alphabetic';c.textAlign='left'}
function metrics(c,text,font,weight,size,spacing){
 setFont(c,font,weight,size);let m=c.measureText(text),n=Array.from(text).length;
 return {left:m.actualBoundingBoxLeft||0,right:m.actualBoundingBoxRight||m.width,ascent:m.actualBoundingBoxAscent||size*.75,descent:Math.max(0,m.actualBoundingBoxDescent||0),width:m.width+Math.max(0,n-1)*spacing,inkWidth:Math.max(1,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||m.width)+Math.max(0,n-1)*spacing)}
}
function fillSpaced(c,text,x,y,spacing){
 if(Math.abs(spacing)<.01){c.fillText(text,x,y);return}
 if('letterSpacing' in c){c.letterSpacing=spacing+'px';c.fillText(text,x,y);c.letterSpacing='0px';return}
 let prefix='';for(const ch of Array.from(text)){c.fillText(ch,x+c.measureText(prefix).width+Array.from(prefix).length*spacing,y);prefix+=ch}
}
function sampleRegion(r){
 const x=clamp(Math.floor(r.x)-2,0,source.width-1),y=clamp(Math.floor(r.y)-2,0,source.height-1),w=clamp(Math.ceil(r.w)+4,1,source.width-x),h=clamp(Math.ceil(r.h)+4,1,source.height-y);
 const data=sctx.getImageData(x,y,w,h).data,edge=[[],[],[]];const at=(i,j)=>{let q=(j*w+i)*4;return [data[q],data[q+1],data[q+2]]};
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(i===0||i===w-1||j===0||j===h-1){const p=at(i,j);p.forEach((v,k)=>edge[k].push(v))}
 const bg=edge.map(median),picks=[];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const col=at(i,j);picks.push({i,j,col,d:dist(col,bg)})}
 const sorted=picks.slice().sort((a,b)=>b.d-a.d),top=sorted.slice(0,Math.max(1,Math.round(picks.length*.015)));
 const fg=[0,1,2].map(k=>median(top.map(p=>p.col[k]))),contrast=Math.max(12,dist(fg,bg));
 let loX=w,loY=h,hiX=-1,hiY=-1;const alpha=new Float32Array(w*h);
 for(const p of picks){const a=clamp(p.col.reduce((s,v,k)=>s+(v-bg[k])*(fg[k]-bg[k]),0)/(contrast**2),0,1);alpha[p.j*w+p.i]=a;if(a>.25 && p.i>=Math.max(1,r.x-x-1)&&p.i<Math.min(w-1,r.x+r.w-x+1)&&p.j>=Math.max(1,r.y-y-1)&&p.j<Math.min(h-1,r.y+r.h-y+1)){loX=Math.min(loX,p.i);loY=Math.min(loY,p.j);hiX=Math.max(hiX,p.i);hiY=Math.max(hiY,p.j)}}
 if(hiX<loX){loX=2;loY=2;hiX=Math.max(2,w-3);hiY=Math.max(2,h-3)}
 const iw=hiX-loX+1,ih=hiY-loY+1,mask=new Float32Array(iw*ih);
 for(let j=0;j<ih;j++)for(let i=0;i<iw;i++)mask[j*iw+i]=alpha[(j+loY)*w+i+loX];
 return {bg,fg,mask,iw,ih,inkX:x+loX,inkY:y+loY,patch:{x,y,w,h}};
}
function matchFont(r,originalText,preferredFonts=null){
 const sample=sampleRegion(r),{iw,ih,mask}=sample,txt=originalText.trim();let best=null;
 if(!txt)return {...sample,font:'Inter',weight:'400',size:Math.max(8,ih*1.25),spacing:0,baseline:sample.inkY+ih,score:null};
 scratch.width=iw+8;scratch.height=ih+8;
 const candidates=preferredFonts||autoFonts.concat(txt.length>=5&&!/^[\d.,%kKmM+-]+$/.test(txt)?serifFonts:[]);
 for(const f of candidates)for(const weight of (customFonts.find(a=>a.family===f)?[customFonts.find(a=>a.family===f).weight]:f==='Open Sans'?['400','600','700']:['400','700'])){
   const m0=metrics(sc,txt,f,weight,40,0),estimate=40*ih/Math.max(1,m0.ascent+m0.descent);
   for(const offset of [-1.5,-.75,0,.75,1.5]){
     const size=clamp(Math.round((estimate+offset)*4)/4,5,300),m=metrics(sc,txt,f,weight,size,0),n=Array.from(txt).length;
     const inferred=n>1?clamp((iw-m.inkWidth)/(n-1),-1.8,2.5):0;
     for(const spacing of [...new Set([0,Math.round(inferred*10)/10])]){
       const q=metrics(sc,txt,f,weight,size,spacing);sc.clearRect(0,0,scratch.width,scratch.height);sc.fillStyle='#000';
       fillSpaced(sc,txt,4+q.left,4+q.ascent,spacing);
       let local=null;
       const d=sc.getImageData(0,0,scratch.width,scratch.height).data,sw=scratch.width,step=Math.max(1,Math.floor(Math.sqrt(iw*ih/6000)));
       for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
         let mse=0,union=0,inkA=0,inkB=0;
         for(let j=0;j<ih;j+=step)for(let i=0;i<iw;i+=step){let a=d[((j+4-dy)*sw+i+4-dx)*4+3]/255,b=mask[j*iw+i];mse+=(a-b)**2;union+=Math.max(a,b);inkA+=a;inkB+=b}
         const score=mse/Math.max(1,union)+Math.abs(inkA-inkB)/Math.max(1,inkB)*.7+Math.abs(q.inkWidth-iw)/Math.max(1,iw)*.15+Math.abs(q.ascent+q.descent-ih)/Math.max(1,ih)*.15+Math.abs(spacing)*.02+(Math.abs(dx)+Math.abs(dy))*.01+(serifFonts.includes(f)?.12:0);
         if(!local||score<local.score)local={score,dx,dy};
       }
       if(!best||local.score<best.score)best={font:f,weight,size,spacing,baseline:sample.inkY+q.ascent+local.dy,score:local.score};
     }
   }
 }
 return {...sample,...best};
}
function expandGroups(ws){
 const groups=new Map();for(const w of ws){if(!groups.has(w.line))groups.set(w.line,[]);groups.get(w.line).push(w)}
 return [...groups.values()].flatMap(group=>{
   group.sort((a,b)=>a.x-b.x);const runs=[];let part=[];
   for(const w of group){const prev=part.at(-1);if(prev&&w.x-prev.x-prev.w>Math.max(prev.h,w.h)*2.5){runs.push(part);part=[]}part.push(w)}
   if(part.length)runs.push(part);
   return runs.map((g,i)=>{const x=Math.min(...g.map(w=>w.x)),y=Math.min(...g.map(w=>w.y));return {id:'l-'+g[0].id+'-'+i,text:g.map(w=>w.text).join(' '),x,y,w:Math.max(...g.map(w=>w.x+w.w))-x,h:Math.max(...g.map(w=>w.y+w.h))-y,confidence:Math.min(...g.map(w=>w.confidence)),parts:g}})
 });
}
function currentRegions(){return mode==='lines'?lines:mode==='numbers'?words.filter(w=>/\d/.test(w.text)):['manual','smallscan'].includes(mode)?[]:words}
function updateZoom(){if(!source.width||$('stage').hidden)return;if(autoZoom)zoom=Math.min(1,Math.max(.05,Math.min(($('viewport').clientWidth-64)/source.width,($('viewport').clientHeight-64)/source.height)));view.style.width=source.width*zoom+'px';view.style.height=source.height*zoom+'px';$('zoomLabel').textContent=Math.round(zoom*100)+'%';drawBoxes()}
function drawBoxes(){
 $('boxes').replaceChildren();$('boxes').className=($('regions').checked?'':'quiet ')+(['manual','smallscan'].includes(mode)&&!stylePicking?'manual':'')+(stylePicking?' picking':'');
 $('boxes').hidden=compareOriginal;
 if(compareOriginal)return;
 if(['manual','smallscan'].includes(mode)&&!stylePicking)return;
 for(const r of (stylePicking?words:currentRegions())){const el=document.createElement('div');el.className='region'+(selected?.id===r.id?' selected':'')+(edits.some(e=>e.id===r.id)?' edited':'');el.dataset.id=r.id;el.title=edits.find(e=>e.id===r.id)?.text??r.text;el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label','Edit '+r.text);Object.assign(el.style,{left:(r.x-1)*zoom+'px',top:(r.y-1)*zoom+'px',width:(r.w+2)*zoom+'px',height:(r.h+2)*zoom+'px'});el.addEventListener('click',()=>stylePicking?copyStyle(r):select(r));el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();stylePicking?copyStyle(r):select(r)}});$('boxes').append(el)}
}
function nearbyLimit(r){let n=source.width-r.x;for(const w of words){if(w.x>=r.x+r.w&&Math.min(r.y+r.h,w.y+w.h)-Math.max(r.y,w.y)>Math.min(r.h,w.h)*.45){const originalGap=w.x-r.x-r.w;const keepGap=Math.min(originalGap,Math.max(4,Math.round(Math.min(r.h,w.h)*.38)));n=Math.min(n,w.x-r.x-keepGap)}}return Math.max(r.w,n)}
function reconstructBackground(c,e){
 const {x,y,w,h}=e.patch;
 const d=sctx.getImageData(x,y,w,h),a=d.data,bg=e.bg,edges=new Uint8ClampedArray(a);
 // Blend clean top and bottom border samples, ignoring samples contaminated by ink.
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const k=(j*w+i)*4,top=i*4,bot=((h-1)*w+i)*4,t=j/Math.max(1,h-1);
   for(let p=0;p<3;p++){
     const tc=[edges[top],edges[top+1],edges[top+2]],bc=[edges[bot],edges[bot+1],edges[bot+2]];
     const av=dist(tc,bg)<22?tc[p]:bg[p],bv=dist(bc,bg)<22?bc[p]:bg[p];a[k+p]=Math.round(av*(1-t)+bv*t);
   }a[k+3]=255;
 }
 c.putImageData(d,x,y);
}
// Detect disjoint character ink spans from the original word. For same-length
// numeric edits, retain the original pixels of every unchanged character.
function glyphSpans(r,text){
 const q=sampleRegion(r),cols=[];
 for(let x=0;x<q.iw;x++){let sum=0;for(let y=0;y<q.ih;y++)sum+=q.mask[y*q.iw+x];cols.push(sum)}
 for(const threshold of [.27,.5,.8,1.1,1.5]){const spans=[];let start=-1;
 for(let x=0;x<=cols.length;x++){const on=x<cols.length&&cols[x]>threshold;if(on&&start<0)start=x;if(!on&&start>=0){spans.push({x:q.inkX+start,w:x-start});start=-1}}
 if(spans.length===Array.from(text).length)return spans}
 return null;
}
function drawNumericPartial(c,e){
 const before=Array.from(e.originalText),after=Array.from(e.text);
 if(!/^[\d.,%kKmM+\-]+$/.test(e.originalText)||before.length!==after.length||!before.some((ch,i)=>ch===after[i])||!before.some((ch,i)=>ch!==after[i]))return false;
 const spans=glyphSpans(e.region,e.originalText);if(!spans)return false;
 for(let i=0;i<before.length;){
  if(before[i]===after[i]){i++;continue}
  let j=i+1;while(j<before.length&&before[j]!==after[j])j++;
  const first=spans[i],last=spans[j-1],left=i>0?Math.max(spans[i-1].x+spans[i-1].w,first.x-1):Math.max(e.patch.x,first.x-1),right=j<spans.length?Math.min(spans[j].x,last.x+last.w+1):Math.min(e.patch.x+e.patch.w,last.x+last.w+1);
  const patch={x:left,y:e.patch.y,w:Math.max(1,right-left),h:e.patch.h};
  const sub={...e,patch,inkX:first.x};if(e.reconstruct)reconstructBackground(c,sub);else{c.fillStyle=hex(e.bg);c.fillRect(patch.x,patch.y,patch.w,patch.h)}
  const txt=after.slice(i,j).join(''),m=metrics(c,txt,e.font,e.weight,e.size,e.spacing),sx=Math.min(1,(right-first.x)/Math.max(1,m.inkWidth));
  c.save();c.beginPath();c.rect(patch.x,patch.y,patch.w,patch.h);c.clip();c.translate(first.x,e.baseline+e.shift);c.scale(sx,1);setFont(c,e.font,e.weight,e.size);c.fillStyle=e.color;fillSpaced(c,txt,m.left,0,e.spacing);c.restore();
  i=j;
 }
 return true;
}
// Build a glyph bank from the actual screenshot, keeping only confidently
// recognized, separated numeric glyphs. A compatible original digit can be
// reused at native resolution instead of drawing an approximate font.
function makeGlyphBank(){
 const bank={};
 for(const r of words){
   if(r.confidence<65||!/^\d[\d.,%kKmM]*$/.test(r.text)||r.text.length>12)continue;
   const spans=glyphSpans(r,r.text);if(!spans)continue;
   const q=sampleRegion(r);
   Array.from(r.text).forEach((ch,i)=>{
     if(!/^\d$/.test(ch))return;
     const span=spans[i];let top=q.ih,bottom=-1;
     for(let y=0;y<q.ih;y++)for(let x=Math.max(0,span.x-q.inkX);x<Math.min(q.iw,span.x+span.w-q.inkX);x++)if(q.mask[y*q.iw+x]>.22){top=Math.min(top,y);bottom=Math.max(bottom,y)}
     if(bottom<top)return;
     (bank[ch]??=[]).push({x:span.x,y:q.inkY+top,w:span.w,h:bottom-top+1,fg:q.fg,bg:q.bg});
   });
 }
 return bank;
}
function compatibleGlyph(e,ch,m){
 if(!glyphCache)glyphCache=makeGlyphBank();
 const fg=rgb(e.color),h=m.ascent+m.descent,w=m.inkWidth;
 const options=(glyphCache[ch]||[]).filter(g=>Math.abs(g.h-h)<=1.5&&Math.abs(g.w-w)<=2.2&&dist(g.fg,fg)<=25&&dist(g.bg,e.bg)<=13);
 options.sort((a,b)=>Math.abs(a.h-h)+Math.abs(a.w-w)+dist(a.fg,fg)/20-(Math.abs(b.h-h)+Math.abs(b.w-w)+dist(b.fg,fg)/20));
 return options[0];
}
function drawNumberWithSourceGlyphs(c,e,txt,x,y,sx){
 if(!/^\d+$/.test(txt)||txt.length>12||e.manualStyle)return false;
 setFont(c,e.font,e.weight,e.size);
 const chars=Array.from(txt),items=chars.map((ch,i)=>{
   const m=metrics(c,ch,e.font,e.weight,e.size,0),g=compatibleGlyph(e,ch,m);
   const pen=c.measureText(chars.slice(0,i).join('')).width+i*e.spacing;
   return {ch,m,g,pen};
 });
 if(!items.some(i=>i.g))return false;
 const full=metrics(c,txt,e.font,e.weight,e.size,e.spacing);
 c.save();c.translate(x,y);c.scale(sx,1);setFont(c,e.font,e.weight,e.size);c.fillStyle=e.color;
 for(const i of items){
   if(i.g){const g=i.g;c.drawImage(source,g.x,g.y,g.w,g.h,full.left+i.pen-i.m.left,-i.m.ascent,g.w,g.h)}
   else c.fillText(i.ch,full.left+i.pen,0);
 }
 c.restore();return true;
}
function drawEdit(c,e){
 if(e.text===e.originalText)return;
 if(drawNumericPartial(c,e))return;
 if(e.reconstruct)reconstructBackground(c,e);else{c.fillStyle=hex(e.bg);c.fillRect(e.patch.x,e.patch.y,e.patch.w,e.patch.h)}
 if(!e.text)return;
 const m=metrics(c,e.text,e.font,e.weight,e.size,e.spacing),max=e.fitWidth?e.iw:nearbyLimit(e.region),sx=Math.min(1,max/Math.max(1,m.inkWidth));
 if(/^\d+$/.test(e.originalText)&&drawNumberWithSourceGlyphs(c,e,e.text,e.inkX,e.baseline+e.shift,sx))return;
 c.save();c.translate(e.inkX,e.baseline+e.shift);c.scale(sx,1);setFont(c,e.font,e.weight,e.size);c.fillStyle=e.color;fillSpaced(c,e.text,m.left,0,e.spacing);c.restore();
}
function fitCached(r){const key=r.id+'|'+r.text;let f=fitCache.get(key);if(!f){f=matchFont(r,r.text);fitCache.set(key,f)}return f}
function fitSmallWord(r){
 const f=fitCached(r);
 if(r.h>19||!r.text||f.score===null)return f;
 const sameRow=words.filter(w=>w.id!==r.id&&w.text.length>=5&&w.h>=r.h*.72&&w.h<=r.h*1.4&&Math.min(w.y+w.h,r.y+r.h)-Math.max(w.y,r.y)>=Math.min(w.h,r.h)*.6&&Math.abs(w.x-r.x)<r.h*24).sort((a,b)=>Math.abs(a.x-r.x)-Math.abs(b.x-r.x));
 for(const ref of sameRow.slice(0,3)){
  const s=sampleRegion(ref);if(dist(s.fg,f.fg)>30||dist(s.bg,f.bg)>18)continue;
  const match=fitCached(ref);if(match.score===null||match.score>.5||match.font===f.font)return f;
  const guided=matchFont(r,r.text,[match.font]);
  if(guided.score<=f.score+.065&&Math.abs(guided.size-match.size)<=Math.max(3,match.size*.25))return guided;
 }
 return f;
}
function makeEdit(r){
 const f=fitSmallWord(r);
 return {id:r.id,region:r,originalText:r.text,text:r.text,font:f.font,weight:f.weight,size:f.size,spacing:f.spacing,baseline:f.baseline,score:f.score,inkX:f.inkX,inkY:f.inkY,iw:f.iw,ih:f.ih,patch:f.patch,bg:f.bg,color:hex(f.fg),fitWidth:false,reconstruct:true,shift:0};
}
function lineTokens(e){return e.text.trim()?e.text.trim().split(/\s+/):[]}
function validDraft(){return !draft?.region.parts||draft.region.parts.length===lineTokens(draft).length}
function draftChanges(e){
 if(!e)return [];
 if(!e.region.parts){if(e.replaceAll){return words.filter(r=>r.text===e.region.text).map(r=>r.id===e.id?e:{...makeEdit(r),text:e.text})}return [e]}
 const tokens=lineTokens(e);
 if(tokens.length!==e.region.parts.length)return [];
 return e.region.parts.map((r,i)=>{
   const previous=edits.find(q=>q.id===r.id);
   if(tokens[i]===r.text)return null;
   if(previous?.text===tokens[i])return previous;
   return {...makeEdit(r),text:tokens[i]};
 }).filter(Boolean);
}
function draftIDs(){if(!draft||!validDraft())return new Set();return new Set(draft.region.parts?.map(p=>p.id)||(draft.replaceAll?words.filter(r=>r.text===draft.region.text).map(r=>r.id):[draft.id]))}
function render(){
 if($('stage').hidden)return;ctx.clearRect(0,0,view.width,view.height);ctx.drawImage(source,0,0);
 if(!compareOriginal){const ids=draftIDs();for(const e of edits)if(!ids.has(e.id))drawEdit(ctx,e);
 for(const e of draftChanges(draft))drawEdit(ctx,e);}
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;$('export').disabled=false;
 $('saveProject').disabled=false;$('compare').disabled=false;$('reset').disabled=!edits.length&&!draft;$('rescan').disabled=scanning||!!edits.length||!!draft;
}
function populateForm(e){
 $('advanced').hidden=!!e.region.parts;
 $('lineNote').hidden=!e.region.parts;
 $('originalText').value=e.originalText;$('replacement').value=e.text;$('font').value=e.font;$('size').value=e.size;$('weight').value=e.weight;$('spacing').value=e.spacing;$('shift').value=e.shift;$('color').value=e.color;$('fitWidth').checked=e.fitWidth;$('reconstruct').checked=e.reconstruct;
 $('sourceText').textContent=e.originalText||'Manual region';
 $('selectedKind').textContent=e.region.parts?'Line':/\d/.test(e.originalText)?'Value':'Word';
 $('selectedSize').textContent=e.region.parts?'Individual word styles':e.font+' · '+e.size+'px · '+e.weight;
 $('match').textContent=e.region.parts?'Per-word match':e.score===null?'Manual':e.score<.20?'Strong match':e.score<.45?'Close match':'Approximate';
 const duplicates=words.filter(r=>r.text===e.region.text).length;
 $('allWrap').hidden=!!e.region.parts||duplicates<2||!e.region.text;$('allLabel').textContent='Replace all '+duplicates+' matching words';$('applyAll').checked=!!e.replaceAll;
 $('restoreSelection').hidden=!edits.some(a=>a.id===e.id||e.region.parts?.some(p=>p.id===a.id));
}
function select(r){
 if(r.w*r.h>200000||r.h>300){status('For accurate matching, select a smaller region tightly around the text.');return}
 if(compareOriginal)setCompare(false);
 if(stylePicking&&draft){copyStyle(r);return}
 if(draft&&!apply())return;
 selected=r;const existing=edits.find(e=>e.id===r.id);
 if(r.parts){const current=r.parts.map(p=>edits.find(e=>e.id===p.id)?.text??p.text).join(' ');draft={id:r.id,region:r,originalText:r.text,text:current,font:'Inter',weight:'400',size:16,spacing:0,shift:0,color:'#000000',fitWidth:false,reconstruct:true,score:null}}
 else if(existing)draft={...clone(existing),replaceAll:false};
 else draft=makeEdit(r);
 $('hint').hidden=true;$('inspector').hidden=false;populateForm(draft);drawBoxes();render();$('replacement').focus();$('replacement').select();status('Editing '+(r.text||'selected area')+' · original position preserved');
}
function readForm(){
 if(!draft)return;
 if(compareOriginal)setCompare(false);draft.text=$('replacement').value;draft.replaceAll=!$('allWrap').hidden&&$('applyAll').checked; if(draft.region.parts){$('apply').disabled=!validDraft();$('lineNote').textContent=validDraft()?'Only changed words are redrawn; untouched text stays identical.':'Keep the same number of words in line mode. Select individual words to add or remove text.';render();return}draft.font=$('font').value;draft.size=clamp(Number($('size').value)||12,5,300);draft.weight=$('weight').value;draft.spacing=clamp(Number($('spacing').value)||0,-3,10);draft.shift=clamp(Number($('shift').value)||0,-50,50);draft.color=$('color').value;draft.fitWidth=$('fitWidth').checked;draft.reconstruct=$('reconstruct').checked;render();
}
function closeInspector(){$('apply').disabled=false;draft=null;selected=null;stylePicking=false;$('hint').hidden=false;$('inspector').hidden=true;drawBoxes();render();updateResults();refreshChanges()}
function apply(){
 if(!draft)return true;
 readForm();if(!validDraft()){status('Select individual words to change the word count.');return false}
 const ids=draftIDs(),updates=new Map(draftChanges(draft).filter(e=>e.text!==e.originalText).map(e=>[e.id,{...e,replaceAll:false}]));
 const next=[];for(const old of edits){if(!ids.has(old.id))next.push(old);else if(updates.has(old.id)){next.push(updates.get(old.id));updates.delete(old.id)}}next.push(...updates.values());
 if(JSON.stringify(next)!==JSON.stringify(edits)){undo.push(clone(edits));redo=[];edits=next}
 closeInspector();status('Edit applied · '+edits.length+' changes');return true;
}
function changeMode(m){if(draft&&!apply())return;mode=m;for(const k of ['words','numbers','lines','manual','smallscan'])$(k).classList.toggle('active',k===m);drawBoxes();updateResults();if(m==='smallscan')status('Drag around small text to scan that area at higher resolution.')}
function updateResults(){
 $('results').replaceChildren();const q=$('search').value.toLowerCase().trim(),rs=mode==='manual'?[]:currentRegions();$('regionCount').textContent=rs.length;
 for(const r of rs.filter(r=>!q||r.text.toLowerCase().includes(q)||(edits.find(e=>e.id===r.id)?.text||'').toLowerCase().includes(q)).slice(0,750)){const b=document.createElement('button');const e=edits.find(e=>e.id===r.id);b.textContent=e?e.text:r.text;if(e)b.className='result-edited';b.onclick=()=>{select(r);const box=$('boxes').querySelector('[data-id="'+r.id+'"]');box?.scrollIntoView({block:'nearest',inline:'nearest'})};$('results').append(b)}
 if(!rs.length){const p=document.createElement('p');p.className='empty-list';p.textContent=mode==='manual'?'Drag around text in the image.':mode==='smallscan'?'Drag around small text to recognize it.':'No text regions yet.';$('results').append(p)}
}
async function loadImage(blob,name){
 if(!blob?.type.startsWith('image/')){status('Choose an image file.');return} if((edits.length||draft)&&!confirm('Open a new image? Save your current project first if you want to keep its edits.'))return;
 const run=++generation,url=URL.createObjectURL(blob),im=new Image();try{im.src=url;await im.decode()}catch{status('Unable to open this image.');return}finally{URL.revokeObjectURL(url)}
 if(run!==generation)return;
 if(im.width*im.height>30e6){status('Image too large. Use a screenshot under 30 megapixels.');return}
 imageName=name.replace(/\.[^.]+$/,'');$('fileName').textContent=imageName;compareOriginal=false;source.width=view.width=im.width;source.height=view.height=im.height;sctx.drawImage(im,0,0);words=[];lines=[];edits=[];undo=[];redo=[];fitCache.clear();glyphCache=null;draft=null;selected=null;autoZoom=true;$('engine').textContent='Scanning';$('empty').hidden=true;$('stage').hidden=false;$('dimensions').textContent=im.width+' × '+im.height;$('search').value='';closeInspector();updateResults();updateZoom();setCompare(false);await recognizeImage(run);
}
async function recognizeImage(run=++generation){
 scanning=true;render();$('engine').textContent='Scanning';status('Recognizing text…');
 try{
  await Promise.all(['Inter','Roboto','Lato','Open Sans'].flatMap(f=>(f==='Open Sans'?['400','600','700']:['400','700']).map(w=>document.fonts.load(fontString(f,w,20)))));await document.fonts.ready;
  const data=await detectText(run);if(!data||run!==generation)return;
  words=data.words;lines=expandGroups(words);fitCache.clear();glyphCache=null;$('engine').textContent=data.engine;drawBoxes();updateResults();status(words.length+' text regions detected'+data.notes+' · click to edit');
 }catch(err){if(run!==generation)return;$('engine').textContent='Manual';status('OCR unavailable: '+err.message+' Drag select still works.');changeMode('manual')}finally{if(run===generation){scanning=false;render()}}
}
function exportPNG(){
 if($('stage').hidden)return;
 if(draft&&!apply())return;setCompare(false);render();const out=document.createElement('canvas');out.width=view.width;const footer=Math.max(32,Math.round(view.width*.024));out.height=view.height+footer;const c=out.getContext('2d');c.drawImage(view,0,0);c.fillStyle='#243145';c.fillRect(0,view.height,out.width,footer);c.fillStyle='white';c.font='700 '+Math.max(13,Math.round(footer*.42))+'px Inter, Arial, sans-serif';c.textBaseline='middle';c.textAlign='center';c.fillText('EDITED MOCKUP  •  Screenshot Studio',out.width/2,view.height+footer/2);
 out.toBlob(b=>{const a=document.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=imageName+'-edited-mockup.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000)},'image/png');status('Exported PNG with edited mockup label');
}
for(const f of fonts){const o=document.createElement('option');o.value=o.textContent=f;$('font').append(o)}
for(const f of formFields)$(f).addEventListener('input',()=>{if(draft&&['font','size','weight','spacing','color','shift'].includes(f))draft.manualStyle=true;readForm()});$('applyAll').addEventListener('change',readForm);
$('originalText').addEventListener('change',()=>{if(draft&&!draft.region.parts){draft.originalText=$('originalText').value;$('refit').click()}});
$('refit').onclick=()=>{if(!draft||draft.region.parts)return;const fit=matchFont(draft.region,$('originalText').value);Object.assign(draft,{originalText:$('originalText').value,font:fit.font,weight:fit.weight,size:fit.size,spacing:fit.spacing,baseline:fit.baseline,score:fit.score,manualStyle:false});populateForm(draft);render()};
$('apply').onclick=apply;$('cancel').onclick=()=>{closeInspector();status('Edit cancelled')};$('replacement').addEventListener('keydown',e=>{if(e.key==='Enter')apply();if(e.key==='Escape')closeInspector()});
$('undo').onclick=()=>{if(!undo.length)return;redo.push(clone(edits));edits=undo.pop();closeInspector();status('Undo applied')};$('redo').onclick=()=>{if(!redo.length)return;undo.push(clone(edits));edits=redo.pop();closeInspector();status('Redo applied')};
$('export').onclick=exportPNG;$('open').onclick=$('emptyOpen').onclick=()=>$('file').click();$('file').onchange=()=>{const f=$('file').files[0];if(f)loadImage(f,f.name);$('file').value=''};
$('search').oninput=updateResults;$('regions').onchange=drawBoxes;
for(const m of ['words','numbers','lines','manual','smallscan'])$(m).onclick=()=>changeMode(m);
$('plus').onclick=()=>{autoZoom=false;zoom=clamp(zoom*1.25,.05,5);updateZoom()};$('minus').onclick=()=>{autoZoom=false;zoom=clamp(zoom/1.25,.05,5);updateZoom()};$('fit').onclick=()=>{autoZoom=true;updateZoom()};window.addEventListener('resize',updateZoom);
$('viewport').addEventListener('dragover',e=>e.preventDefault());$('viewport').addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)loadImage(f,f.name)});
document.addEventListener('paste',e=>{const f=[...e.clipboardData.items].find(x=>x.type.startsWith('image/'))?.getAsFile();if(f){e.preventDefault();loadImage(f,'pasted-screenshot.png')}});
function point(e){const b=$('boxes').getBoundingClientRect();return{x:clamp((e.clientX-b.left)/zoom,0,source.width),y:clamp((e.clientY-b.top)/zoom,0,source.height)}}
$('boxes').onpointerdown=e=>{if(!['manual','smallscan'].includes(mode)||stylePicking||scanning)return;drawStart=point(e);$('boxes').setPointerCapture(e.pointerId);dragBox=document.createElement('div');dragBox.className='drawrect'+(mode==='smallscan'?' scan-area':'');$('boxes').append(dragBox)};
$('boxes').onpointermove=e=>{if(!drawStart)return;const p=point(e);Object.assign(dragBox.style,{left:Math.min(p.x,drawStart.x)*zoom+'px',top:Math.min(p.y,drawStart.y)*zoom+'px',width:Math.abs(p.x-drawStart.x)*zoom+'px',height:Math.abs(p.y-drawStart.y)*zoom+'px'})};
$('boxes').onpointercancel=()=>{drawStart=null;dragBox?.remove();dragBox=null};
$('boxes').onpointerup=e=>{if(!drawStart)return;const p=point(e),r={id:'m'+Date.now(),x:Math.round(Math.min(p.x,drawStart.x)),y:Math.round(Math.min(p.y,drawStart.y)),w:Math.round(Math.abs(p.x-drawStart.x)),h:Math.round(Math.abs(p.y-drawStart.y)),text:''};drawStart=null;dragBox.remove();if(r.w>2&&r.h>2){if(mode==='smallscan')scanSmallArea(r);else select(r)}};
$('boxes').addEventListener('click',e=>{
 if(e.target!==$('boxes')||['manual','smallscan'].includes(mode)||compareOriginal||stylePicking)return;
 const p=point(e),distance=r=>Math.hypot(Math.max(r.x-p.x,0,p.x-r.x-r.w),Math.max(r.y-p.y,0,p.y-r.y-r.h));
 const nearest=currentRegions().filter(r=>distance(r)*zoom<=6).sort((a,b)=>distance(a)-distance(b)||a.w*a.h-b.w*b.h)[0];
 if(nearest)select(nearest);
});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click()}});
