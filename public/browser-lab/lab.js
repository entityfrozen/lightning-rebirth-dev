import {APP_ORIGIN,isBrowserOrigin,publicAddress} from '../browser-policy.js';

const root='/browser-lab/';
const status=document.querySelector('#status'),frame=document.querySelector('#view');
let started=false;
function report(state,message){
 status.textContent=message;
 parent.postMessage({type:'chroma-browser-status',state,message},APP_ORIGIN);
}
class WorkerTransport {
 ready=true;
 constructor(ticket){this.ticket=ticket;}
 async init(){}
 async request(remote,method,body,headers,signal){
  if(!publicAddress(remote.href,true)||!['GET','HEAD'].includes(method))throw Error('This request is not enabled');
  const accept=headers?.find(([name])=>name.toLowerCase()==='accept')?.[1]||'*/*';
  const res=await fetch(root+'relay?url='+encodeURIComponent(remote.href),{
   method:'POST',credentials:'omit',signal,
   headers:{Authorization:'Bearer '+this.ticket,'X-Chroma-Method':method,'X-Chroma-Accept':accept}
  });
  if(!res.ok)throw Error(await res.text());
  const meta=JSON.parse(decodeURIComponent(res.headers.get('X-Chroma-Response')));
  return {...meta,body:await res.arrayBuffer()};
 }
 connect(url,protocols,headers,onopen,onmessage,onclose,onerror){
  queueMicrotask(()=>onerror('WebSockets are not enabled'));
  return [()=>{},()=>{}];
 }
}
function deadline(promise,message,ms=20000){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]).finally(()=>clearTimeout(timer));
}
async function start(url,ticket){
 if(!isBrowserOrigin(location.origin)||!publicAddress(url)||!navigator.serviceWorker)throw Error('Browser is unavailable');
 const registration=await navigator.serviceWorker.register(root+'sw.js',{scope:root});
 const active=registration.active||(await deadline(navigator.serviceWorker.ready,'Service worker timed out')).active;
 if(!active)throw Error('No active service worker');
 const {Controller}=globalThis.$scramjetController;
 const controller=new Controller({
  serviceworker:active,transport:new WorkerTransport(ticket),
  config:{prefix:root+'view/',scramjetPath:root+'vendor/scramjet.js',injectPath:root+'vendor/controller.inject.js',wasmPath:root+'vendor/scramjet.wasm'}
 });
 await deadline(controller.wait(),'Browser controller timed out');
 const view=controller.createFrame(frame);
 frame.addEventListener('load',()=>{
  try{
   const doc=frame.contentDocument;
   if(!doc||doc.URL==='about:blank')return;
   const text=doc.body?.textContent?.trim()||'';
   if(text.startsWith('Internal Service Worker Error:')||text.startsWith('Not found')){
    report('error','The website could not be loaded');return;
   }
   report('loaded','Page loaded');status.hidden=true;frame.hidden=false;
  }catch{report('error','Could not verify the page');}
 });
 report('loading','Opening page…');view.go(url);
}
window.addEventListener('message',event=>{
 if(event.origin!==APP_ORIGIN||event.source!==parent||event.data?.type!=='chroma-browser-open'||started)return;
 const {url,ticket}=event.data;
 if(typeof ticket!=='string'||!publicAddress(url))return;
 started=true;start(url,ticket).catch(error=>report('error',error.message));
});
if(isBrowserOrigin(location.origin))parent.postMessage({type:'chroma-browser-ready'},APP_ORIGIN);
