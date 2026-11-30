import {APP_ORIGIN,isBrowserOrigin,allowedAddress} from '/browser-policy.js';
import LibcurlClient from '/assets/scramjet2/index.mjs';

const root='/browser-v2/',vendor='/assets/scramjet2/';
const status=document.querySelector('#status'),frame=document.querySelector('#view');
let started=false,view,controller,lastUrl='';
const tell=(type,extra={})=>parent.postMessage({type,...extra},APP_ORIGIN);
function report(message,error=false){
 status.textContent=message;status.hidden=false;frame.hidden=true;
 tell('chroma-browser-state',{message,error});
}
function deadline(promise,label,ms=20000){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]).finally(()=>clearTimeout(timer));
}
async function activeWorker(registration){
 if(registration.active?.state==='activated')return registration.active;
 const worker=registration.installing||registration.waiting||registration.active;
 if(!worker)throw Error('Service worker unavailable');
 await deadline(new Promise((resolve,reject)=>{
  const check=()=>{if(worker.state==='activated'){worker.removeEventListener('statechange',check);resolve();}else if(worker.state==='redundant'){worker.removeEventListener('statechange',check);reject(Error('Service worker failed'));}};
  worker.addEventListener('statechange',check);check();
 }),'Service worker');
 return worker;
}
function actual(){
 try{
  const current=new URL(frame.contentWindow.location.href);
  const prefix=new URL(view.prefix,location.origin);
  if(current.origin!==prefix.origin||!current.pathname.startsWith(prefix.pathname))return null;
  const url=controller.config.codec.decode(current.pathname.slice(prefix.pathname.length)+current.search)+current.hash;
  return allowedAddress(url)?url:null;
 }catch{return null;}
}
function sync(){
 const url=actual();
 if(url&&url!==lastUrl){lastUrl=url;tell('chroma-browser-url',{url});}
}
frame.addEventListener('load',()=>{
 if(!view||frame.contentWindow?.location?.href==='about:blank')return;
 try{
  const body=frame.contentDocument?.body?.textContent?.trim()||'';
  if(/^Internal Service Worker Error|^Not found$|^Message:/.test(body)){report(body.slice(0,350),true);return;}
 }catch{}
 if(!actual()){report('Could not verify the loaded page.',true);return;}
 status.hidden=true;frame.hidden=false;sync();tell('chroma-browser-state',{message:'Loaded · Scramjet 2.1',error:false});
});
setInterval(()=>{if(!frame.hidden)sync();},750);
async function start(ticket,url){
 if(!navigator.serviceWorker)throw Error('Service workers are unavailable');
 const registration=await navigator.serviceWorker.register(root+'sw.js',{scope:root});
 const serviceworker=await activeWorker(registration);
 const transport=new LibcurlClient({wisp:'wss://'+location.host+'/wisp/'+ticket+'/'});
 const {Controller}=globalThis.$scramjetController;
 controller=new Controller({serviceworker,transport,config:{
  prefix:root+'view/',scramjetPath:vendor+'scramjet.js',injectPath:vendor+'controller.inject.js',wasmPath:vendor+'scramjet.wasm'
 }});
 await deadline(controller.wait(),'Scramjet controller');
 view=controller.createFrame(frame);
 lastUrl=url;report('Opening '+new URL(url).hostname+'…');view.go(url);
}
window.addEventListener('message',event=>{
 if(event.origin!==APP_ORIGIN||event.source!==parent||started)return;
 const data=event.data;
 if(data?.type!=='chroma-browser-open'||data.engine!=='scramjet2'||!/^[A-Za-z0-9_-]{43}$/.test(data.ticket||'')||!allowedAddress(data.url))return;
 started=true;start(data.ticket,data.url).catch(error=>report(error.message,true));
});
if(isBrowserOrigin(location.origin))tell('chroma-browser-ready');
