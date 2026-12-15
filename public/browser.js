import {allowedAddress,isBrowserOrigin,parseAddress,pushAddress,stepAddress,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN} from './browser-policy.js';
export {parseAddress,pushAddress,stepAddress};
export const normalizeEngine=value=>['interstellar','scramjet2','scramjet','ultraviolet'].includes(value)?value:'scramjet2';
export const browserEngine=account=>{try{return normalizeEngine(localStorage.getItem('chroma.browser.engine.'+account));}catch{return 'scramjet2';}};
export function setBrowserEngine(account,value){try{localStorage.setItem('chroma.browser.engine.'+account,normalizeEngine(value));}catch{}};
export const enginePath=engine=>normalizeEngine(engine)==='scramjet2'?'/browser-v2/':'/browser-runtime/';
let sessionPromise=null,sessionExpiry=0,sessionMounts=0;
export function getSession(api,{fresh=false}={}){
 if(fresh||!sessionPromise||Date.now()>=sessionExpiry||sessionMounts>=4){sessionExpiry=Date.now()+8*60*1000;sessionMounts=0;const request=api('/api/browser/session',{});sessionPromise=request;request.catch(()=>{if(sessionPromise===request)sessionPromise=null;});}
 sessionMounts++;return sessionPromise;
}
export function mountBrowser(stage,tab,{api,account,engine:preferredEngine,onNavigate,onPopup}){
 const shell=document.createElement('section');shell.className='browser-surface';
 const status=document.createElement('div');status.className='browser-status';status.setAttribute('role','status');status.textContent='Opening…';
 const external=document.createElement('a');external.href=tab.url;external.target='_blank';external.rel='noopener noreferrer';external.textContent='Open in new Chroma tab';
 const copy=document.createElement('button');copy.type='button';copy.textContent='Copy address';
 copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(external.href);status.textContent='Address copied';}catch{status.textContent='Clipboard unavailable. Select and copy the address manually.';}});
 const reconnect=document.createElement('button');reconnect.type='button';reconnect.textContent='Reconnect';reconnect.hidden=true;
 const row=document.createElement('div');row.className='browser-status-row';row.append(status,reconnect,copy,external);shell.append(row);stage.append(shell);
 if(!allowedAddress(tab.url)){status.textContent='This address is not a supported public website. Use a public HTTP or HTTPS domain.';return ()=>{};}
 function makeFrame(){const f=document.createElement('iframe');f.title='Browser tab';f.className='browser-view';f.referrerPolicy='no-referrer';f.setAttribute('allow','fullscreen; autoplay');f.allowFullscreen=true;f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');return f;}
 let iframe=makeFrame();shell.append(iframe);
 const engine=normalizeEngine(preferredEngine??browserEngine(account));
 let disposed=false,origin='',timer,started=false,session=null,lastPopup=0;
 function onMessage(event){if(disposed||event.source!==iframe.contentWindow||event.origin!==origin)return;const d=event.data;
  if(d?.type==='chroma-browser-ready'&&!started){started=true;if(session&&!disposed)iframe.contentWindow.postMessage({type:'chroma-browser-open',ticket:session.ticket,url:tab.url,engine},origin);}
  if(d?.type==='chroma-browser-state'){clearTimeout(timer);status.textContent=String(d.message||'');reconnect.hidden=d.error!==true;}
  if(d?.type==='chroma-browser-popup'&&typeof d.url==='string'&&d.url.length<=4000&&allowedAddress(d.url)&&Date.now()-lastPopup>=500){lastPopup=Date.now();onPopup?.(d.url);}
  if(d?.type==='chroma-browser-url'&&allowedAddress(d.url)){external.href=d.url;onNavigate(d.url);}
 }
 window.addEventListener('message',onMessage);
 function open(fresh=false){
  clearTimeout(timer);reconnect.hidden=true;status.textContent=fresh?'Reconnecting…':'Opening…';
  started=false;session=null;origin='';
  const next=makeFrame();iframe.replaceWith(next);iframe=next;
  getSession(api,{fresh}).then(s=>{
   if(disposed||iframe!==next)return;
   if(!isBrowserOrigin(s.origin))throw Error('Invalid browser runtime');
   session=s;origin=s.origin;next.src=origin+enginePath(engine)+(location.origin===NEW_PAGES_APP_ORIGIN?'?parent=new-pages':location.origin===PAGES_APP_ORIGIN?'?parent=pages':'');
   timer=setTimeout(()=>{status.textContent='Browser startup timed out.';reconnect.hidden=false;},30000);
  }).catch(e=>{if(!disposed&&iframe===next){status.textContent=e.message;reconnect.hidden=false;}});
 }
 reconnect.addEventListener('click',()=>{if(!disposed&&!reconnect.hidden)open(true);});
 open();
 return ()=>{disposed=true;clearTimeout(timer);window.removeEventListener('message',onMessage);iframe.remove();};
}
