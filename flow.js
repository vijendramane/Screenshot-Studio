'use strict';
// Work from original coordinates on each render. Move entire untouched text runs
// as pixels, retaining their antialiasing, mixed weights and baseline.
const layoutMap=new Map();
function boundsFor(r){
 if(r.parts){
  const a=r.parts.map(boundsFor);
  const x=Math.min(...a.map(w=>w.x));
  return {x,w:Math.max(...a.map(w=>w.x+w.w))-x};
 }
 return layoutMap.get(r.id)||r;
}
function placeRegion(el,r){
 const b=boundsFor(r);
 Object.assign(el.style,{left:(b.x-1)*zoom+'px',top:(r.y-1)*zoom+'px',width:(b.w+2)*zoom+'px',height:(r.h+2)*zoom+'px'});
}
function lineSpace(e,requested){
 const r=e.region, right=r.x+r.w;
 const row=words.filter(w=>w.id!==r.id&&w.x>=right-1&&Math.min(w.y+w.h,r.y+r.h)-Math.max(w.y,r.y)>.48*Math.min(w.h,r.h)).sort((a,b)=>a.x-b.x);
 const tail=[];
 let prev=r;
 for(const w of row){
  const gap=w.x-prev.x-prev.w;
  if(gap>Math.max(prev.h,w.h)*1.04||gap<2||w.h>r.h*2.1||/^[|•·]$/.test(w.text))break;
  tail.push(w);prev=w;
 }
 const from=tail.length?Math.max(right+1,tail[0].x-2):right;
 const end=tail.length?Math.max(...tail.map(w=>boundsFor(w).x+boundsFor(w).w))+1:right;
 const top=Math.max(0,Math.min(r.y,...tail.map(w=>w.y))-2);
 const bottom=Math.min(source.height,Math.max(r.y+r.h,...tail.map(w=>w.y+w.h))+2);
 const h=bottom-top;
 const width=Math.min(source.width-end,requested+3,row[tail.length]?row[tail.length].x-end:Infinity);
 if(requested<0){
  if(!tail.length)return 0;
  const run=ctx.getImageData(from,top,end-from,h);
  ctx.putImageData(run,from+requested,top);
  reconstructBackground(ctx,{bg:e.bg,patch:{x:end+requested,y:top,w:-requested,h}});
  for(const w of tail){
   const b=boundsFor(w);layoutMap.set(w.id,{x:b.x+requested,w:b.w});
  }
  return requested;
 }
 if(width<=0)return 0;
 const pixels=sctx.getImageData(end,top,width,h).data;
 let room=width;
 check:for(let x=0;x<width;x++){
  for(let y=0;y<h;y++){
   const i=4*(x+y*width);
   if(Math.max(...e.bg.map((v,j)=>Math.abs(v-pixels[i+j])))>38){room=x;break check}
  }
 }
 const move=Math.max(0,Math.min(requested,room-2));
 if(move&&tail.length){
  const run=ctx.getImageData(from,top,end-from,h);
  ctx.putImageData(run,from+move,top);
  reconstructBackground(ctx,{bg:e.bg,patch:{x:from,y:top,w:move,h}});
  for(const w of tail){
   const b=boundsFor(w);layoutMap.set(w.id,{x:b.x+move,w:b.w});
  }
 }
 return move;
}
function layoutEdits(active){
 layoutMap.clear();
 let tight=false,shifted=false;
 if(!compareOriginal)for(const e of active.sort((a,b)=>b.region.x-a.region.x)){
  if(e.text===e.originalText)continue;
  const r=e.region;
  const desired=Math.ceil(metrics(ctx,e.text,e.font,e.weight,e.size,e.spacing).inkWidth);
  let limit=e.fitWidth?e.iw:nearbyLimit(r);
  if(!e.fitWidth&&e.text&&desired!==e.iw&&/\d/.test(e.originalText)&&/\d/.test(e.text)){
   const diff=desired-e.iw;
   if(diff<0)drawEdit(ctx,e,limit);
   const moved=diff?lineSpace(e,diff):0;
   shifted ||= moved!==0;
   if(diff<0){layoutMap.set(e.id,{x:r.x,w:desired});continue}
   limit=e.iw+Math.max(0,moved);
  }
  if(desired>limit+1&&!e.fitWidth)tight=true;
  drawEdit(ctx,e,limit);
  layoutMap.set(e.id,{x:r.x,w:Math.max(4,Math.min(limit,desired)+e.inkX-r.x)});
 }
 const msg=$('flowNote');
 msg.hidden=!draft||(!tight&&!shifted);
 msg.textContent=tight?'Limited room. Text is narrowed to avoid overlap. Try a smaller font or select a wider area.':'Spacing adjusted to keep the original type size.';
 msg.classList.toggle('warning',tight);
 const boxes=$('boxes').children;
 const regions=stylePicking?words:currentRegions();
 if(boxes.length===regions.length)regions.forEach((r,i)=>placeRegion(boxes[i],r));
}
