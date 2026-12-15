import {browserParentOrigin,BACKEND_BROWSER_ORIGIN,isBrowserOrigin,allowedAddress,routeWebsitePopups} from '/browser-policy.js';
import {NativeHttpTransport} from './native-transport.js';

const root='/browser-v2/',vendor='/assets/scramjet2/';
const loading=document.querySelector('#loading'),status=document.querySelector('#status'),frame=document.querySelector('#view'),retry=document.querySelector('#retry');
let started=false,view,controller,lastUrl='',transportName='epoxy',wisp='',browserTicket='';
const appOrigin=browserParentOrigin(location.search);
const tell=(type,extra={})=>parent.postMessage({type,...extra},appOrigin);
function report(message,error=false){
 if(error&&/MuxTaskEnded|Multiplexor task ended/.test(message))message='Browser connection ended. Use Reconnect in Chroma to start a new session. '+message.slice(0,350);
 if(error)message+=' · Runtime: '+location.hostname+' · Transport: '+transportName;
 status.textContent=message;loading.hidden=false;frame.hidden=true;
 retry.hidden=!(error&&controller&&view&&transportName==='epoxy');
 tell('chroma-browser-state',{message,error});
}
function deadline(promise,label,ms=20000){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]).finally(()=>clearTimeout(timer));
}
async function activeWorker(registration){
 if(!registration.installing&&!registration.waiting&&registration.active?.state==='activated')return registration.active;
 const worker=registration.installing||registration.waiting||registration.active;
 if(!worker)throw Error('Service worker unavailable');
 await deadline(new Promise((resolve,reject)=>{
  const check=()=>{if(worker.state==='activated'){worker.removeEventListener('statechange',check);resolve();}else if(worker.state==='redundant'){worker.removeEventListener('statechange',check);reject(Error('Service worker failed'));}};
  worker.addEventListener('statechange',check);check();
 }),'Service worker');
 return worker;
}
function decode(href){
 try{
  const current=new URL(href);
  const prefix=new URL(view.prefix,location.origin);
  if(current.origin!==prefix.origin||!current.pathname.startsWith(prefix.pathname))return null;
  const url=controller.config.codec.decode(current.pathname.slice(prefix.pathname.length)+current.search)+current.hash;
  return allowedAddress(url)?url:null;
 }catch{return null;}
}
function actual(){try{return decode(frame.contentWindow.location.href);}catch{return null;}}
function routePopups(win,base=()=>actual()||lastUrl){routeWebsitePopups(win,{decode,base,onOpen:url=>tell('chroma-browser-popup',{url}),runtimeOrigin:location.origin});}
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
 routePopups(frame.contentWindow);loading.hidden=true;retry.hidden=true;frame.hidden=false;sync();tell('chroma-browser-state',{message:'Loaded · Scramjet 2.1 / '+(location.origin===BACKEND_BROWSER_ORIGIN?'Cloudflare HTTP + ':'')+(transportName==='epoxy'?'Epoxy':'Libcurl'),error:false});
});
async function getTransport(name){
 // Both official packages expose their transport class as an ESM default.
 // Import only the selected client so a failure in one cannot break the other.
 const {default:Client}=name==='epoxy'
  ?await import('/assets/scramjet2/epoxy-client.mjs')
  :await import('/assets/scramjet2/libcurl-client.mjs');
 if(typeof Client!=='function')throw Error('Official '+name+' module has no default transport export');
 const transport=new Client({wisp});
 return location.origin===BACKEND_BROWSER_ORIGIN?new NativeHttpTransport(transport,browserTicket,{onSessionExpired:()=>report('HTTP session expired or request allowance exhausted. Use Reconnect in Chroma.',true)}):transport;
}
retry.addEventListener('click',async()=>{
 if(!view||!controller||transportName!=='epoxy'||!allowedAddress(lastUrl))return;
 transportName='libcurl';
 try{
  report('Retrying with Libcurl…');
  controller.setTransport(await getTransport(transportName));
  await view.go(lastUrl);
 }catch(error){report(error.message,true);}
});
async function start(ticket,url){
 if(!navigator.serviceWorker)throw Error('Service workers are unavailable');
 const registration=await navigator.serviceWorker.register(root+'sw.js',{scope:root,type:'classic',updateViaCache:'none'});
 await deadline(navigator.serviceWorker.ready,'Service worker readiness');
 const serviceworker=await activeWorker(registration);
 browserTicket=ticket;
 wisp='wss://'+location.host+'/wisp/'+ticket+'/';
 const {Controller,config}=globalThis.$scramjetController;
 // Follow the official bootstrap's path configuration and controller setup.
 Object.assign(config,{
  prefix:root+'view/',scramjetPath:vendor+'scramjet.js',injectPath:vendor+'controller.inject.js',wasmPath:vendor+'scramjet.wasm'
 });
 let transport;
 try{transport=await getTransport(transportName);}
 catch(error){
  if(transportName!=='epoxy')throw error;
  console.warn('Epoxy module startup failed; trying the official Libcurl module.',error);
  transportName='libcurl';
  transport=await getTransport(transportName);
 }
 controller=new Controller({serviceworker,transport});
 await deadline(controller.wait(),'Scramjet controller');
 const {ManagedPlugin}=globalThis.$scramjetController;
 const {UrlWatcherPlugin}=globalThis.$scramjetUtils;
 const watcher=new UrlWatcherPlugin(url=>{if(allowedAddress(url)&&url!==lastUrl){lastUrl=url;tell('chroma-browser-url',{url});}});
 // The post-init hook catches popups before site scripts run. Older builds
 // without this plugin API still receive the document-load fallback.
 if(typeof ManagedPlugin==='function'){
  class PopupPlugin extends ManagedPlugin{
   constructor(){super('chroma-popup-routing',[]);}
   install(target){super.install(target);if(target.hooks?.init?.post)this.tap(target.hooks.init.post,context=>routePopups(context.window,()=>String(context.client.url)));}
  }
  view=controller.createFrame(frame,{plugins:[watcher,new PopupPlugin()]});
 }else view=controller.createFrame(frame,{plugins:[watcher]});
 lastUrl=url;report('Opening '+new URL(url).hostname+'…');await view.go(url);
}
window.addEventListener('message',event=>{
 if(event.origin!==appOrigin||event.source!==parent||started)return;
 const data=event.data;
 if(data?.type!=='chroma-browser-open'||data.engine!=='scramjet2'||!/^[A-Za-z0-9_-]{43}$/.test(data.ticket||'')||!allowedAddress(data.url))return;
 started=true;start(data.ticket,data.url).catch(error=>report(error.message,true));
});
if(isBrowserOrigin(location.origin))tell('chroma-browser-ready');
