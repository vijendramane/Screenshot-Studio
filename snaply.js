'use strict';
const root=document.documentElement;
function useTheme(dark){
 root.dataset.theme=dark?'dark':'light';
 $('theme').textContent=dark?'☀':'☾';
 $('theme').setAttribute('aria-pressed',String(dark));
 try{localStorage.setItem('snaply.theme',root.dataset.theme)}catch{}
}
try{useTheme(localStorage.getItem('snaply.theme')==='dark')}catch{useTheme(false)}
$('theme').onclick=()=>useTheme(root.dataset.theme!=='dark');
function compactMode(active){
 root.classList.toggle('compact',active);
 $('focusMode').setAttribute('aria-pressed',String(active));
 updateZoom();syncPopover();
}
$('focusMode').onclick=()=>compactMode(!root.classList.contains('compact'));
function syncPopover(){
 const pop=$('quick');
 const target=document.querySelector('#boxes .selected');
 pop.hidden=!draft||!target||!root.classList.contains('compact')||compareOriginal||stylePicking;
 if(pop.hidden)return;
 const warn=$('quickWarning');warn.hidden=$('flowNote').hidden||!$('flowNote').classList.contains('warning');warn.textContent=$('flowNote').textContent;
 const pos=target.getBoundingClientRect(),area=$('viewport').getBoundingClientRect();
 if(pos.bottom<area.top||pos.top>area.bottom||pos.right<area.left||pos.left>area.right){pop.hidden=true;return}
 const x=clamp(pos.left,area.left+6,area.right-pop.offsetWidth-6);
 pop.style.left=x+'px';pop.style.top=(pos.bottom+pop.offsetHeight+15>area.bottom?pos.top-pop.offsetHeight-10:pos.bottom+10)+'px';
 if($('inlineEdit').value!==draft.text)$('inlineEdit').value=draft.text;
 $('quickApply').disabled=!validDraft();
}
$('inlineEdit').oninput=()=>{$('replacement').value=$('inlineEdit').value;readForm()};
$('inlineEdit').onkeydown=e=>{if(e.key==='Enter')apply();if(e.key==='Escape')closeInspector()};
$('quickApply').onclick=apply;
$('quickCancel').onclick=()=>$('cancel').click();
$('viewport').addEventListener('scroll',syncPopover);
new ResizeObserver(()=>{updateZoom();syncPopover()}).observe($('viewport'));
for(const id of ['plus','minus','fit','zoomSelected'])$(id).addEventListener('click',syncPopover);
$('advanced').open=innerHeight>=800;
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'&&!$('stage').hidden){
  e.preventDefault();showList(false);$('search').focus();$('search').select()
 }
});
window.addEventListener('scroll',syncPopover,{passive:true});
window.addEventListener('resize',syncPopover);
