const root='/browser-lab/';
const status=document.querySelector('#status');
const frame=document.querySelector('#view');

class FixtureTransport {
 ready=true;
 async init(){}
 async request(remote,method,body,headers,signal){
  if(remote.href!=='https://example.com/'||method!=='GET')throw Error('Only the smoke-test destination is enabled');
  const res=await fetch(root+'fixture',{signal,credentials:'omit'});
  if(!res.ok)throw Error('Fixture request failed: '+res.status);
  return res.json();
 }
 connect(url,protocols,headers,onopen,onmessage,onclose,onerror){
  queueMicrotask(()=>onerror('WebSockets are not part of this test'));
  return [()=>{},()=>{}];
 }
}

async function start(){
 if(location.hostname!=='browser-chroma-staging.perissological.workers.dev')throw Error('Incorrect browser origin');
 const registration=await navigator.serviceWorker.register(root+'sw.js',{scope:root});
 const sw=registration.active||(await navigator.serviceWorker.ready).active;
 if(!sw)throw Error('No active service worker');
 const {Controller}=globalThis.$scramjetController;
 const controller=new Controller({
  serviceworker:sw,transport:new FixtureTransport(),
  config:{prefix:root+'view/',scramjetPath:root+'vendor/scramjet.js',injectPath:root+'vendor/controller.inject.js',wasmPath:root+'vendor/scramjet.wasm'}
 });
 await Promise.race([controller.wait(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Controller timed out')),15000))]);
 const view=controller.createFrame(frame);
 frame.addEventListener('load',()=>{
  try{
   status.textContent=frame.contentDocument?.querySelector('h1')?.textContent==='Example Domain'?'Scramjet rendered Example Domain':'Frame loaded; fixture not verified';
  }catch{status.textContent='Frame loaded; fixture not verified';}
 });
 status.textContent='Controller ready; opening fixture…';
 view.go('https://example.com/');
}
start().catch(error=>{status.textContent=error.message;});
