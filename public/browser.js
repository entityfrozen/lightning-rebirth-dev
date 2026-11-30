import {allowedAddress,isBrowserOrigin,parseAddress,pushAddress,stepAddress} from './browser-policy.js';
export {parseAddress,pushAddress,stepAddress};
export const normalizeEngine=value=>['scramjet2','scramjet','ultraviolet'].includes(value)?value:'scramjet2';
export const browserEngine=account=>{try{return normalizeEngine(localStorage.getItem('chroma.browser.engine.'+account));}catch{return 'scramjet2';}};
export function setBrowserEngine(account,value){try{localStorage.setItem('chroma.browser.engine.'+account,normalizeEngine(value));}catch{}};
export const enginePath=engine=>normalizeEngine(engine)==='scramjet2'?'/browser-v2/':'/browser-runtime/';
let sessionPromise=null,sessionExpiry=0;
function getSession(api){
 if(!sessionPromise||Date.now()>=sessionExpiry){sessionExpiry=Date.now()+8*60*1000;sessionPromise=api('/api/browser/session',{}).catch(e=>{sessionPromise=null;throw e;});}
 return sessionPromise;
}
export function mountBrowser(stage,tab,{api,account,engine:preferredEngine,onNavigate}){
 const shell=document.createElement('section');shell.className='browser-surface';
 const status=document.createElement('div');status.className='browser-status';status.setAttribute('role','status');status.textContent='Opening…';
 const external=document.createElement('a');external.href=tab.url;external.target='_blank';external.rel='noopener noreferrer';external.textContent='Open in browser';
 const row=document.createElement('div');row.className='browser-status-row';row.append(status,external);shell.append(row);stage.append(shell);
 if(!allowedAddress(tab.url)){status.textContent='This website is not enabled in staging. Open it in your browser instead.';return ()=>{};}
 const iframe=document.createElement('iframe');iframe.title='Browser tab';iframe.className='browser-view';iframe.referrerPolicy='no-referrer';iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');shell.append(iframe);
 const engine=normalizeEngine(preferredEngine??browserEngine(account));
 let disposed=false,origin='',timer,started=false;
 function onMessage(event){if(disposed||event.source!==iframe.contentWindow||event.origin!==origin)return;const d=event.data;
  if(d?.type==='chroma-browser-ready'&&!started){started=true;getSession(api).then(s=>{if(!disposed)iframe.contentWindow.postMessage({type:'chroma-browser-open',ticket:s.ticket,url:tab.url,engine},origin);}).catch(e=>{status.textContent=e.message;});}
  if(d?.type==='chroma-browser-state'){clearTimeout(timer);status.textContent=String(d.message||'');}
  if(d?.type==='chroma-browser-url'&&allowedAddress(d.url)){external.href=d.url;onNavigate(d.url);}
 }
 window.addEventListener('message',onMessage);
 getSession(api).then(s=>{if(disposed)return;if(!isBrowserOrigin(s.origin))throw Error('Invalid browser runtime');origin=s.origin;iframe.src=origin+enginePath(engine);timer=setTimeout(()=>{status.textContent='Browser startup timed out. Refresh to retry.';},30000);}).catch(e=>{if(!disposed)status.textContent=e.message;});
 return ()=>{disposed=true;clearTimeout(timer);window.removeEventListener('message',onMessage);iframe.remove();};
}
