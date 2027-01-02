'use strict';
const searchBox = $('search').parentElement;
function showList(history){
  $('hist').setAttribute('aria-pressed',history);
  $('det').setAttribute('aria-pressed',!history);
  $('changes').hidden=!history;
  searchBox.hidden=$('results').hidden=history;
  highlightRow();
}
function highlightRow(){
  for(const row of document.querySelectorAll('[data-region]')){
    row.classList.toggle('chosen',!!selected && row.dataset.region===String(selected.id));
    if(row.classList.contains('chosen')&&!row.parentElement.hidden)row.scrollIntoView({block:'nearest'});
  }
}
function resetLists(){
  mode='words';
  document.querySelectorAll('.tool').forEach(b=>b.classList.toggle('active',b.id==='words'));
  $('results').scrollTop=$('changes').scrollTop=0;
  showList(false);
}
$('det').onclick=()=>showList(false);
$('hist').onclick=()=>showList(true);
$('search').addEventListener('input',()=>{$('results').scrollTop=0;highlightRow()});
$('pasteKey').textContent=/Mac/.test(navigator.platform)?'⌘ V':'Ctrl V';
$('smallscan').before($('manual'));
for(const tool of document.querySelectorAll('.tool')){
  tool.title=tool.querySelector('small').textContent;
}
const dropLayer=$('dropzone');
function dismissDrop(){dropLayer.hidden=true}
for(const event of ['dragenter','dragover']){
  window.addEventListener(event,e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();e.dataTransfer.dropEffect='copy';dropLayer.hidden=false;
  });
}
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)dismissDrop()});
window.addEventListener('dragend',dismissDrop);
window.addEventListener('blur',dismissDrop);
window.addEventListener('drop',e=>{
  dismissDrop();
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();
  const files=e.dataTransfer.files;
  if(files.length!==1)return status('Drop one image or project at a time.');
  const f=files[0];
  if(/\.ssproject$/i.test(f.name))return openProjectFile(f);
  if(!/^image\/(png|jpeg|webp)$/i.test(f.type)&&!(/\.(png|jpe?g|webp)$/i.test(f.name)&&!f.type))return status('Choose a PNG, JPG, WebP or .ssproject file.');
  const type=f.name.toLowerCase().split('.').pop();
  loadImage(f.type?f:f.slice(0,f.size,'image/'+(type==='jpg'?'jpeg':type)),f.name);
});
