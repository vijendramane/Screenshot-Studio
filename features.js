'use strict';
function setCompare(on){
 compareOriginal=!!on;
 $('compare').classList.toggle('active',compareOriginal);
 $('compare').setAttribute('aria-pressed',String(compareOriginal));
 $('originalBadge').hidden=!compareOriginal;
 drawBoxes();render();
}
function refreshChanges(){
 $('changes').replaceChildren();$('changeCount').textContent=edits.length;
 if(!edits.length){const p=document.createElement('p');p.className='empty-list';p.textContent='Your edits will appear here.';$('changes').append(p);return}
 for(const e of edits){const b=document.createElement('button');b.textContent=e.originalText+' → '+(e.text||'(removed)');b.title=b.textContent;b.onclick=()=>{if(['manual','smallscan'].includes(mode))changeMode('words');select(e.region);$('boxes').querySelector('[data-id="'+e.id+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})};$('changes').append(b)}
}
function copyStyle(region){
 if(!draft||!stylePicking)return;
 stylePicking=false;const r=region.parts?.[0]||region;
 const ref=edits.find(e=>e.id===r.id)||makeEdit(r);
 Object.assign(draft,{font:ref.font,weight:ref.weight,size:ref.size,spacing:ref.spacing,color:ref.color,score:null,manualStyle:true});
 populateForm(draft);drawBoxes();render();status('Copied style from '+r.text+' · position retained');$('replacement').focus();
}
function downloadBlob(blob,name){
 const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);
}
function fileDataURL(file){
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(file)});
}
function validateProject(p){
 if(!p||p.format!=='ScreenshotStudio' || p.version!==1||typeof p.image!=='string'||!p.image.startsWith('data:image/png;base64,')||p.image.length>100e6||!Array.isArray(p.words)||!Array.isArray(p.edits)||!Array.isArray(p.fonts||[]))throw Error('This is not a valid Screenshot Studio project.');
 if(p.words.length>15000||p.edits.length>15000||(p.fonts||[]).length>30)throw Error('Project exceeds supported limits.');
 const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 const str=(s,max=3000)=>typeof s==='string'&&s.length<=max;
 const rect=r=>r&&finite(r.x,0,100000)&&finite(r.y,0,100000)&&finite(r.w,1,100000)&&finite(r.h,1,100000);
 const region=r=>rect(r)&&str(r.id,60)&&/^[\w-]+$/.test(r.id)&&str(r.text,3000)&&!r.parts;
 if(!p.words.every(region))throw Error('Invalid recognized text in project.');
 const ids=new Set(p.words.map(w=>w.id));if(ids.size!==p.words.length)throw Error('Duplicate regions.');
 const validEdit=e=>e&&str(e.id,60)&&region(e.region)&&e.id===e.region.id&&str(e.originalText)&&str(e.text)&&str(e.font,80)&&['400','500','600','700'].includes(String(e.weight))&&finite(e.size,5,300)&&finite(e.spacing,-3,10)&&finite(e.shift,-50,50)&&finite(e.baseline,-100,100000)&&finite(e.inkX,0,100000)&&finite(e.inkY,0,100000)&&finite(e.iw,1,100000)&&finite(e.ih,1,100000)&&rect(e.patch)&&Array.isArray(e.bg)&&e.bg.length===3&&e.bg.every(v=>finite(v,0,255))&&/^#[a-f0-9]{6}$/i.test(e.color);
 if(!p.edits.every(validEdit)||new Set(p.edits.map(e=>e.id)).size!==p.edits.length)throw Error('Invalid edits in project.');
 if(!(p.fonts||[]).every(f=>f&&/^ImportedFont-\d+$/.test(f.family)&&str(f.name,255)&&['400','500','600','700'].includes(f.weight)&&typeof f.data==='string'&&/^data:[^,]*;base64,/.test(f.data)&&f.data.length<30e6))throw Error('Invalid imported font.');
 return p;
}
function projectPayload(){
 return {format:'ScreenshotStudio',version:1,imageName,image:source.toDataURL('image/png'),engine:$('engine').textContent,words:clone(words),edits:clone(edits),fonts:clone(customFonts)};
}
function saveProject(){
 if($('stage').hidden)return;
 if(draft&&!apply())return;
 const p=projectPayload();downloadBlob(new Blob([JSON.stringify(p)],{type:'application/json'}),imageName+'.ssproject');status('Project saved · original and editable changes included');
}
async function registerCustomFont(f){
 if(customFonts.some(a=>a.family===f.family)){const existing=customFonts.find(a=>a.family===f.family);if(existing.data===f.data&&existing.weight===f.weight)return;throw Error('Imported font name conflict. Reopen the app and load the project.')}
 const bytes=await (await fetch(f.data)).arrayBuffer();
 const face=new FontFace(f.family,bytes,{weight:f.weight});
 await face.load();document.fonts.add(face);
 customFonts.push(f);fonts.push(f.family);autoFonts.push(f.family);
 const option=document.createElement('option');option.value=f.family;option.textContent=f.name;$('font').append(option);fitCache.clear();glyphCache=null;
}
async function importFont(file){
 if(!file||!draft||draft.region.parts)return;
 if(file.size>15e6){status('Font file exceeds 15 MB.');return}
 try{
   let id=1;while(customFonts.some(f=>f.family==='ImportedFont-'+id))id++;
   const f={family:'ImportedFont-'+id,name:file.name,weight:$('weight').value,data:await fileDataURL(file)};
   await registerCustomFont(f);
   if(!draft)return;const fitted=matchFont(draft.region,draft.originalText,[f.family]);
   Object.assign(draft,{font:f.family,weight:fitted.weight,size:fitted.size,spacing:fitted.spacing,baseline:fitted.baseline,score:fitted.score,manualStyle:true});
   populateForm(draft);render();status('Imported '+file.name+' · matched size and baseline');
 }catch(err){status('Unable to load font: '+err.message)}
}
async function openProjectFile(file){
 if(!file)return;
 if(file.size>140e6){status('Project exceeds 140 MB.');return}
 if((edits.length||draft)&&!confirm('Open another project? Save the current one first if you want to retain its edits.'))return;
 try{
  const p=validateProject(JSON.parse(await file.text())),im=new Image();im.src=p.image;await im.decode();
  if(!im.width||!im.height||im.width*im.height>30e6)throw Error('Project image exceeds supported dimensions.');
  const within=r=>r.x+r.w<=im.width+1&&r.y+r.h<=im.height+1;
  if(!p.words.every(within)||!p.edits.every(e=>within(e.region)&&within(e.patch)))throw Error('Project contains out-of-bounds regions.');
  // Fonts are registered before drawing. Rename colliding family identifiers.
  const mapping={};
  for(const f of p.fonts||[]){let family=f.family;if(customFonts.some(a=>a.family===family&&(a.data!==f.data||a.weight!==f.weight))){let id=1;while(customFonts.some(a=>a.family==='ImportedFont-'+id))id++;family='ImportedFont-'+id}
   mapping[f.family]=family;await registerCustomFont({...f,family});
  }
  const reloaded=p.edits.map(e=>({...e,font:mapping[e.font]||e.font,replaceAll:false}));
  if(reloaded.some(e=>!fonts.includes(e.font)))throw Error('Project contains a missing font.');
  ++generation;scanning=false;fitCache.clear();glyphCache=null;draft=null;selected=null;undo=[];redo=[];words=p.words;lines=expandGroups(words);edits=reloaded;source.width=view.width=im.width;source.height=view.height=im.height;sctx.drawImage(im,0,0);imageName=String(p.imageName||'Screenshot').slice(0,255);
  $('fileName').textContent=imageName;$('dimensions').textContent=im.width+' × '+im.height;$('engine').textContent=String(p.engine||'Project').slice(0,30);$('empty').hidden=true;$('stage').hidden=false;autoZoom=true;compareOriginal=false;$('search').value='';closeInspector();setCompare(false);changeMode('words');updateZoom();status('Project loaded · '+edits.length+' editable changes');
 }catch(err){status('Unable to open project: '+err.message)}
}
function restoreSelected(){
 if(!draft)return;const ids=new Set(draft.region.parts?.map(p=>p.id)||[draft.id]);undo.push(clone(edits));redo=[];edits=edits.filter(e=>!ids.has(e.id));closeInspector();status('Selected text restored');
}
$('compare').onclick=()=>setCompare(!compareOriginal);
$('reset').onclick=()=>{if(!edits.length&&!draft)return;undo.push(clone(edits));redo=[];edits=[];closeInspector();setCompare(false);status('Original restored · undo available')};
$('rescan').onclick=()=>{if(!edits.length&&!draft&&!scanning)recognizeImage()};
$('saveProject').onclick=saveProject;
$('openProject').onclick=()=>$('projectFile').click();
$('projectFile').onchange=()=>{const f=$('projectFile').files[0];if(f)openProjectFile(f);$('projectFile').value=''};
$('fontUpload').onclick=()=>$('fontFile').click();
$('fontFile').onchange=()=>{const f=$('fontFile').files[0];if(f)importFont(f);$('fontFile').value=''};
$('restoreSelection').onclick=restoreSelected;
$('pickStyle').onclick=()=>{if(!draft||draft.region.parts)return;stylePicking=!stylePicking;drawBoxes();status(stylePicking?'Click a reference word with the desired typography.':'Style copy cancelled');};
$('viewport').addEventListener('dragover',()=> $('viewport').classList.add('dragover'));
$('viewport').addEventListener('dragleave',()=> $('viewport').classList.remove('dragover'));
$('viewport').addEventListener('drop',()=> $('viewport').classList.remove('dragover'));
document.addEventListener('keydown',e=>{
 if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
 if(e.key==='Escape'){if(stylePicking){stylePicking=false;drawBoxes();status('Style copy cancelled')}else if(draft)closeInspector();return}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveProject();return}
 if(e.metaKey||e.ctrlKey||e.altKey)return;
 const modes={'1':'words','2':'numbers','3':'lines','4':'manual','5':'smallscan'};
 if(modes[e.key])changeMode(modes[e.key]);
 if(e.key===' '&&!$('stage').hidden){e.preventDefault();setCompare(!compareOriginal)}
 if(e.key==='+'||e.key==='=')$('plus').click();
 if(e.key==='-')$('minus').click();
});

$('zoomSelected').onclick=()=>{
 if(!selected)return;
 autoZoom=false;zoom=clamp(Math.max(zoom,Math.min(4,26/Math.max(1,selected.h))),.05,5);updateZoom();
 const box=$('boxes').querySelector('[data-id="'+selected.id+'"]');box?.scrollIntoView({block:'center',inline:'center'});
};
