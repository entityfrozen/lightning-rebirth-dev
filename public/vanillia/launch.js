import {APP_ORIGIN,isBrowserOrigin,publicAddress} from '/browser-policy.js';

const status=document.querySelector('#status');
let started=false;
const notify=(state,message='')=>parent.postMessage({type:'chroma-vanillia-launch',state,message},APP_ORIGIN);
async function start(url,ticket){
 if(!publicAddress(url)||!/^[A-Za-z0-9_-]{43}$/.test(ticket||''))throw Error('Invalid browser session');
 // The fetch originates on the isolated browser origin, not the app's cross-site form.
 const response=await fetch('/vanillia/start',{
  method:'POST',credentials:'same-origin',referrerPolicy:'origin',
  body:new URLSearchParams({url,ticket})
 });
 if(!response.ok)throw Error(await response.text());
 const result=await response.json();
 const next=new URL(result.location,location.origin);
 if(next.origin!==location.origin||next.pathname!=='/vanillia'||next.searchParams.get('url')!==url)throw Error('Invalid launch destination');
 status.textContent='Opening website…';
 notify('navigating');
 location.replace(next.href);
}
if(isBrowserOrigin(location.origin)&&parent!==window){
 window.addEventListener('message',event=>{
  if(event.origin!==APP_ORIGIN||event.source!==parent||event.data?.type!=='chroma-vanillia-open'||started)return;
  started=true;
  start(event.data.url,event.data.ticket).catch(error=>{
   status.textContent=error.message;
   notify('error',error.message);
  });
 });
 notify('ready');
}else status.textContent='Open this browser from Chroma.';
