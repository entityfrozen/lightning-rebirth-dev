import {APP_ORIGIN,isBrowserOrigin,publicAddress} from '../browser-policy.js';

const root='/browser-lab/';
const status=globalThis.document?.querySelector('#status'),frame=globalThis.document?.querySelector('#view');
let started=false;
function report(state,message){
 status.textContent=message;
 parent.postMessage({type:'chroma-browser-status',state,message},APP_ORIGIN);
}
const MAX_RESPONSE_BYTES=6*1024*1024;

export function decodeRelayMetadata(raw){
 if(!raw||raw.length>12000)throw Error('Invalid browser response');
 let data;
 try{data=JSON.parse(decodeURIComponent(raw));}catch{throw Error('Invalid browser response');}
 if(!data||!Number.isInteger(data.status)||data.status<200||data.status>599||
  typeof data.statusText!=='string'||/[\r\n]/.test(data.statusText)||
  !Array.isArray(data.headers)||!data.headers.every(pair=>Array.isArray(pair)&&pair.length===2&&
   typeof pair[0]==='string'&&typeof pair[1]==='string'&&!/[\r\n]/.test(pair[0]+pair[1])))throw Error('Invalid browser response');
 return {status:data.status,statusText:data.statusText,headers:data.headers};
}

export class WorkerTransport {
 ready=true;
 constructor(ticket,url,fetcher=globalThis.fetch.bind(globalThis)){
  this.ticket=ticket;this.url=url;this.fetcher=fetcher;this.documentStatus=null;
  this.abort=new AbortController();
  this.metrics={requests:0,failed:0,bytes:0,totalMs:0};
 }
 async init(){}
 close(){this.abort.abort();}
 async request(remote,method,body,headers,signal){
  if(!publicAddress(remote.href,true)||!['GET','HEAD'].includes(method))throw Error('This request is not enabled');
  const accept=headers?.find(([name])=>name.toLowerCase()==='accept')?.[1]||'*/*';
  const started=performance.now();
  this.metrics.requests++;
  const signals=[this.abort.signal,AbortSignal.timeout(20000)];
  if(signal)signals.push(signal);
  const requestSignal=AbortSignal.any(signals);
  try{
   const res=await this.fetcher(root+'relay?url='+encodeURIComponent(remote.href),{
    method:'POST',credentials:'omit',cache:'no-store',signal:requestSignal,
    headers:{Authorization:'Bearer '+this.ticket,'X-Chroma-Method':method,'X-Chroma-Accept':accept}
   });
   if(!res.ok){
    const detail=(await res.text()).slice(0,240);
    throw Error('Transport HTTP '+res.status+': '+detail);
   }
   const meta=decodeRelayMetadata(res.headers.get('X-Chroma-Response'));
   const content=await res.arrayBuffer();
   if(content.byteLength>MAX_RESPONSE_BYTES)throw Error('Response too large');
   this.metrics.bytes+=content.byteLength;
   if(remote.href===this.url&&meta.status>=400)this.documentStatus='Website returned HTTP '+meta.status;
   return {...meta,body:content};
  }catch(error){
   this.metrics.failed++;
   if(remote.href===this.url)this.documentStatus=error.message;
   throw error;
  }finally{this.metrics.totalMs+=performance.now()-started;}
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
export function waitForActivatedWorker(workers,registration,timeoutMs=12000){
 return new Promise((resolve,reject)=>{
  const watched=new Set();
  let timer,finished=false;
  function finish(error,worker){
   if(finished)return;
   finished=true;clearTimeout(timer);
   workers.removeEventListener('controllerchange',check);
   registration.removeEventListener('updatefound',check);
   for(const item of watched)item.removeEventListener('statechange',check);
   if(error)reject(error);else resolve(worker);
  }
  function check(){
   if(finished)return;
   const candidates=[workers.controller,registration.active,registration.waiting,registration.installing].filter(Boolean);
   for(const worker of candidates){
    if(!watched.has(worker)){watched.add(worker);worker.addEventListener('statechange',check);}
   }
   const activated=[workers.controller,registration.active].find(worker=>worker?.state==='activated');
   if(activated)finish(null,activated);
  }
  workers.addEventListener('controllerchange',check);
  registration.addEventListener('updatefound',check);
  timer=setTimeout(()=>{
   const state=workers.controller?.state||registration.active?.state||registration.waiting?.state||registration.installing?.state||'missing';
   finish(Error('Service worker activation timed out ('+state+')'));
  },timeoutMs);
  workers.ready.then(check,()=>{});
  check();
 });
}
async function getServiceWorker(){
 const workers=navigator.serviceWorker;
 const registration=await deadline(workers.register(root+'sw.js',{scope:root}),'Service worker registration timed out',10000);
 return waitForActivatedWorker(workers,registration);
}
async function start(url,ticket){
 if(!isBrowserOrigin(location.origin)||!publicAddress(url)||!navigator.serviceWorker)throw Error('Browser is unavailable');
 report('loading','Starting service worker…');
 const active=await getServiceWorker();
 const {Controller,versionInfo}=globalThis.$scramjetController??{};
 if(typeof Controller!=='function')throw Error('Scramjet controller script did not load');
 if(versionInfo?.version&&versionInfo.version!=='0.1.0')throw Error('Unexpected controller version: '+versionInfo.version);
 report('loading','Initializing Scramjet…');
 const transport=new WorkerTransport(ticket,url);
 window.addEventListener('pagehide',()=>transport.close(),{once:true});
 const controller=new Controller({
  serviceworker:active,transport,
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
    report('error',transport.documentStatus||text.slice(0,160));status.hidden=false;frame.hidden=true;return;
   }
   if(transport.documentStatus){report('error',transport.documentStatus);status.hidden=false;frame.hidden=true;return;}
   if(!doc.body){report('error','The website did not return a document');return;}
   if(!text&&!doc.body.children.length){report('error','The website returned an empty document');return;}
   report('loaded','Page loaded');status.hidden=true;frame.hidden=false;
  }catch(error){report('error','Page inspection failed: '+error.message);}
 });
 report('loading','Opening page…');view.go(url);
}
globalThis.window?.addEventListener('message',event=>{
 if(event.origin!==APP_ORIGIN||event.source!==parent||event.data?.type!=='chroma-browser-open'||started)return;
 const {url,ticket}=event.data;
 if(typeof ticket!=='string'||!publicAddress(url))return;
 started=true;start(url,ticket).catch(error=>report('error',error.message));
});
if(globalThis.window&&isBrowserOrigin(location.origin))parent.postMessage({type:'chroma-browser-ready'},APP_ORIGIN);
