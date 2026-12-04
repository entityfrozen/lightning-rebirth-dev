import {initializeEngine} from './startup.js';
import {browserParentOrigin,isBrowserOrigin,allowedAddress,routeWebsitePopups} from '/browser-policy.js';
const status=document.querySelector('#status'),frame=document.querySelector('#view');
let controller,engine='scramjet',started=false,lastUrl='';
const appOrigin=browserParentOrigin(location.search);
const tell=(type,extra={})=>parent.postMessage({type,...extra},appOrigin);
function report(message,error=false){status.textContent=message;status.hidden=false;frame.hidden=true;tell('chroma-browser-state',{message,error});}
const timeout=(promise,ms=20000)=>{let id;return Promise.race([promise,new Promise((_,reject)=>{id=setTimeout(()=>reject(Error('Browser startup timed out')),ms);})]).finally(()=>clearTimeout(id));};
async function activate(reg){
 if(reg.active?.state==='activated')return;
 const worker=reg.installing||reg.waiting||reg.active;
 if(!worker)throw Error('Service worker unavailable');
 await timeout(new Promise((resolve,reject)=>{const check=()=>{if(worker.state==='activated'){worker.removeEventListener('statechange',check);resolve();}else if(worker.state==='redundant')reject(Error('Service worker failed'));};worker.addEventListener('statechange',check);check();}));
}
async function start(ticket){
 if(!navigator.serviceWorker||!globalThis.SharedWorker)throw Error('This browser does not support the required service workers');
 const [{BareMuxConnection},{ScramjetController}]=await Promise.all([import('/baremux/index.mjs'),window.$scramjetLoadController()]);
 controller=new ScramjetController(self.__scramjet$config);
 await initializeEngine({
  initialize:()=>timeout(controller.init()),
  register:()=>navigator.serviceWorker.register('/browser-runtime/sw.js',{scope:'/uv/'}),
  activate
 });
 const connection=new BareMuxConnection('/baremux/worker.js');
 const wisp='wss://'+location.host+'/wisp/'+ticket+'/';
 if(engine==='interstellar')await timeout(connection.setTransport('/epoxy/index.mjs',[{wisp}]));
 else await timeout(connection.setTransport('/libcurl/index.mjs',[{websocket:wisp}]));
}
function open(url){
 if(!allowedAddress(url)){report('This site is not enabled in staging.',true);return;}
 lastUrl=url;report('Opening '+new URL(url).hostname+'…');
 frame.src=engine==='ultraviolet'?'/uv/'+self.__uv$config.encodeUrl(url):controller.encodeUrl(url);
}
function decode(href){
 try{if(href.startsWith(location.origin+'/uv/scramjet/'))return controller.decodeUrl(href);
  if(href.startsWith(location.origin+'/uv/'))return self.__uv$config.decodeUrl(href.slice((location.origin+'/uv/').length));
 }catch{}return null;
}
function actual(){try{return decode(frame.contentWindow.location.href);}catch{return null;}}
function routePopups(){routeWebsitePopups(frame.contentWindow,{decode,base:()=>actual()||lastUrl,onOpen:url=>tell('chroma-browser-popup',{url}),runtimeOrigin:location.origin});}
frame.addEventListener('load',()=>{const url=actual();if(!url)return;routePopups();try{const text=frame.contentDocument?.body?.textContent?.trim()||'';if(/tls handshake eof|SSL connect error|error code 35/i.test(text)){status.textContent='Upstream TLS connection failed. Some Cloudflare-hosted sites cannot be reached by the current browser server.';tell('chroma-browser-state',{message:status.textContent,error:true});frame.hidden=false;status.hidden=true;return;}if(/^Internal Service Worker Error|^Not found$/.test(text)){report('The website could not load.',true);return;}}catch{}status.hidden=true;frame.hidden=false;if(allowedAddress(url)){lastUrl=url;tell('chroma-browser-url',{url});}tell('chroma-browser-state',{message:engine==='interstellar'?'Loaded · Interstellar / Epoxy':'Loaded',error:false});});
setInterval(()=>{if(frame.hidden)return;const url=actual();if(url&&url!==lastUrl&&allowedAddress(url)){lastUrl=url;tell('chroma-browser-url',{url});}},750);
window.addEventListener('message',async event=>{
 if(event.origin!==appOrigin||event.source!==parent)return;
 const d=event.data;
 if(d?.type==='chroma-browser-open'&&!started&&/^[A-Za-z0-9_-]{43}$/.test(d.ticket||'')&&allowedAddress(d.url)){
  started=true;engine=d.engine==='ultraviolet'?'ultraviolet':d.engine==='interstellar'?'interstellar':'scramjet';
  try{await start(d.ticket);open(d.url);}catch(e){report(e.message,true);}
 }
});
if(isBrowserOrigin(location.origin))tell('chroma-browser-ready');
