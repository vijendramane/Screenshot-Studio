'use strict';
/* Self-hosted browser OCR. Each request is processed by a local Web Worker;
 * image bytes are never used as the body of any network request. */
const BrowserOCR = (() => {
 const layouts={sparse:'11',block:'6',line:'7'};
 let worker=null,queue=Promise.resolve(),progress=null;
 function simdSupported(){
  try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}
  catch{return false}
 }
 function paths(){
  const root=new URL('./vendor/ocr/',document.baseURI);
  return {
   workerPath:new URL('worker.min.js',root).href,
   corePath:new URL(simdSupported()?'tesseract-core-simd-lstm.js':'tesseract-core-lstm.js',root).href,
   langPath:new URL('lang/',root).href
  };
 }
 function parseTSV(tsv){
  if(typeof tsv!=='string')throw Error('OCR did not return word positions.');
  const words=[];
  for(const line of tsv.split(/\r?\n/)){
   const f=line.split('\t');if(f.length<12||f[0]!=='5')continue;
   const text=f.slice(11).join('\t').trim(),[x,y,w,h,confidence]=f.slice(6,11).map(Number);
   if(!text||![x,y,w,h,confidence].every(Number.isFinite)||w<=0||h<=0||confidence<0)continue;
   words.push({text,x,y,w,h,confidence,line:f.slice(1,5).join(':')});
  }
  return words;
 }
 function within(promise,ms,message){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer));
 }
 async function create(){
  if(worker)return worker;
  if(location.protocol==='file:')throw Error('Open the hosted page or run a local static web server to enable OCR.');
  if(!globalThis.Tesseract?.createWorker||typeof WebAssembly==='undefined'||typeof Worker==='undefined')throw Error('Your browser does not support the local OCR engine. Use a recent Chrome, Edge, Firefox or Safari.');
  let rejectInit,abandoned=false;
  const fail=new Promise((_,reject)=>{rejectInit=reject});
  // Explicit local paths prevent the upstream library's default CDN fallback.
  const pending=Tesseract.createWorker('eng',1,{
   ...paths(),workerBlobURL:false,gzip:true,cacheMethod:'write',cachePath:'screenshot-studio-eng-v7',
   logger:m=>progress?.(m),errorHandler:e=>rejectInit(Error(String(e)))
  });
  try{
   worker=await within(Promise.race([pending,fail]),45000,'OCR engine loading timed out. Check your connection and reload the page.');
   return worker;
  }catch(e){
   abandoned=true;worker=null;
   pending.then(w=>{if(abandoned)w.terminate()}).catch(()=>{});
   throw e;
  }
 }
 async function reset(){
  const w=worker;worker=null;if(w)try{await w.terminate()}catch{}
 }
 function recognize(bytes,layout='sparse',onProgress=null){
  if(!Object.hasOwn(layouts,layout))return Promise.reject(Error('Unsupported OCR layout.'));
  const task=async()=>{
   progress=onProgress;
   try{
    const w=await create();
    const result=await within(w.recognize(bytes,{tessedit_pageseg_mode:layouts[layout]},{text:false,tsv:true}),120000,'OCR took too long. Try a smaller screenshot or scan the text area.');
    return {engine:'Browser OCR',words:parseTSV(result.data.tsv)};
   }catch(err){await reset();throw err instanceof Error?err:Error(String(err))}
   finally{progress=null}
  };
  const result=queue.then(task);queue=result.catch(()=>{});return result;
 }
 return {recognize,parseTSV,paths,reset};
})();
