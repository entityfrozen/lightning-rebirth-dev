import {allowedAddress,isBrowserOrigin,parseAddress,pushAddress,stepAddress,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN} from './browser-policy.js';
import {isRobloxPreview} from './roblox.js';
export {parseAddress,pushAddress,stepAddress};
export const normalizeEngine=value=>['interstellar','scramjet2','scramjet','ultraviolet'].includes(value)?value:'scramjet2';
export const browserEngine=account=>{try{return normalizeEngine(localStorage.getItem('chroma.browser.engine.'+account));}catch{return 'scramjet2';}};
export function setBrowserEngine(account,value){try{localStorage.setItem('chroma.browser.engine.'+account,normalizeEngine(value));}catch{}};
export const enginePath=engine=>normalizeEngine(engine)==='scramjet2'?'/browser-v2/':'/browser-runtime/';
// Public Roblox pages use their actual origin for login and Web Play.
// Other public sites keep the existing embedded engine and an explicit direct-open option.
export function browserLaunchMode(url,experimental=false){
 if(!allowedAddress(url))return 'unsupported';
 const host=new URL(url).hostname.toLowerCase().replace(/\.$/,'');
 if(host==='roblox.com'||host.endsWith('.roblox.com'))return experimental===true&&isRobloxPreview(url)?'embedded':'direct';
 return 'embedded';
}
export function terminalBrowserState(data){
 return data?.error===true||/^Loaded(?:\s|$)/.test(String(data?.message||''));
}
export function isDirectBrowserLink(a){
 return a?.dataset?.browserDirect==='true'&&a.target==='_blank'&&allowedAddress(a.href);
}
let sessionPromise=null,sessionExpiry=0,sessionMounts=0;
export function getSession(api,{fresh=false}={}){
 if(fresh||!sessionPromise||Date.now()>=sessionExpiry||sessionMounts>=4){sessionExpiry=Date.now()+8*60*1000;sessionMounts=0;const request=api('/api/browser/session',{},20000);sessionPromise=request;request.catch(()=>{if(sessionPromise===request)sessionPromise=null;});}
 sessionMounts++;return sessionPromise;
}
export function mountBrowser(stage,tab,{api,account,engine:preferredEngine,onNavigate,onPopup,onExperiment,runtime}){
 const {document,window,location,loadSession,setTimeout,clearTimeout}=runtime||{document:globalThis.document,window:globalThis.window,location:globalThis.location,loadSession:getSession,setTimeout:globalThis.setTimeout.bind(globalThis),clearTimeout:globalThis.clearTimeout.bind(globalThis)};
 const shell=document.createElement('section');shell.className='browser-surface';
 const status=document.createElement('div');status.className='browser-status';status.setAttribute('role','status');status.textContent='Opening…';
 const external=document.createElement('a');external.href=tab.url;external.target='_blank';external.rel='noopener noreferrer';external.textContent='Open in new Chroma tab';
 const direct=document.createElement('a');direct.target='_blank';direct.rel='noopener noreferrer';direct.dataset.browserDirect='true';direct.textContent='Open original site ↗';direct.className='browser-direct-link';
 const copy=document.createElement('button');copy.type='button';copy.textContent='Copy address';
 copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(external.href);status.textContent='Address copied';}catch{status.textContent='Clipboard unavailable. Select and copy the address manually.';}});
 const reconnect=document.createElement('button');reconnect.type='button';reconnect.textContent='Reconnect';reconnect.hidden=true;
 const row=document.createElement('div');row.className='browser-status-row';row.append(status,reconnect,copy,external,direct);shell.append(row);stage.append(shell);
 if(!allowedAddress(tab.url)){status.textContent='This address is not a supported public website. Use a public HTTP or HTTPS domain.';external.removeAttribute('href');external.hidden=true;direct.hidden=true;copy.disabled=true;return ()=>{};}
 direct.href=tab.url;
 const preview=tab.robloxExperiment===true&&isRobloxPreview(tab.url);
 if(browserLaunchMode(tab.url,preview)==='direct'){
  status.textContent='Roblox · official browser player';external.hidden=true;
  const panel=document.createElement('div');panel.className='browser-native-panel';
  const heading=document.createElement('h2');heading.textContent='Play Roblox on its official site.';
  const description=document.createElement('p');description.textContent='Web Play opens in a real Chrome tab on eligible accounts and devices. Sign in there and select Play in browser. Chroma does not handle your Roblox credentials.';
  const launch=direct.cloneNode(true);launch.textContent='Continue to Roblox ↗';launch.className='browser-native-primary';panel.append(heading,description);if(isRobloxPreview(tab.url)){const tryHere=document.createElement('button');tryHere.type='button';tryHere.className='browser-native-primary';tryHere.textContent='Try in Chroma (experimental)';tryHere.onclick=()=>onExperiment?.();panel.append(tryHere);}panel.append(launch);shell.append(panel);return ()=>{};
 }
 if(preview){const note=document.createElement('div');note.className='browser-preview-note';note.textContent='Experimental Roblox preview · Public browsing only. Use Open original site for sign-in and Web Play if required. A loaded page is not proof that the game engine works.';shell.append(note);}
 function makeFrame(){const f=document.createElement('iframe');f.title='Browser tab';f.className='browser-view';f.referrerPolicy='no-referrer';f.setAttribute('allow','fullscreen; autoplay');f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');return f;}
 let iframe=makeFrame();shell.append(iframe);
 const engine=preview?'scramjet2':normalizeEngine(preferredEngine??browserEngine(account));
 let disposed=false,origin='',timer,started=false,session=null,lastPopup=0;
 function onMessage(event){if(disposed||event.source!==iframe.contentWindow||event.origin!==origin)return;const d=event.data;
  if(d?.type==='chroma-browser-ready'&&!started){started=true;if(session&&!disposed)iframe.contentWindow.postMessage({type:'chroma-browser-open',ticket:session.ticket,url:tab.url,engine},origin);}
  if(d?.type==='chroma-browser-state'){if(terminalBrowserState(d))clearTimeout(timer);status.textContent=String(d.message||'');reconnect.hidden=d.error!==true;}
  if(d?.type==='chroma-browser-popup'&&typeof d.url==='string'&&d.url.length<=4000&&allowedAddress(d.url)&&Date.now()-lastPopup>=500){if(preview&&!isRobloxPreview(d.url)){status.textContent='This preview cannot open an account or game-session link. Use the official site.';return;}lastPopup=Date.now();onPopup?.(d.url);}
  if(d?.type==='chroma-browser-url'&&allowedAddress(d.url)){
   if(preview&&!isRobloxPreview(d.url)){
    // Do not put an account or session-bearing redirect into saved tab history.
    clearTimeout(timer);origin='';session=null;started=false;iframe.src='about:blank';status.textContent='Public preview ended. Use Open original site for account access or game launch.';reconnect.hidden=false;return;
   }
   external.href=d.url;direct.href=d.url;onNavigate(d.url);
  }
 }
 window.addEventListener('message',onMessage);
 function open(fresh=false){
  clearTimeout(timer);reconnect.hidden=true;status.textContent=fresh?'Reconnecting…':'Opening…';
  started=false;session=null;origin='';
  const next=makeFrame();iframe.replaceWith(next);iframe=next;
  timer=setTimeout(()=>{if(disposed||iframe!==next)return;status.textContent='Page is taking longer than expected. Reconnect or open the original site.';reconnect.hidden=false;},45000);
  loadSession(api,{fresh}).then(s=>{
   if(disposed||iframe!==next)return;
   if(!isBrowserOrigin(s.origin))throw Error('Invalid browser runtime');
   session=s;origin=s.origin;next.src=origin+enginePath(engine)+(location.origin===NEW_PAGES_APP_ORIGIN?'?parent=new-pages':location.origin===PAGES_APP_ORIGIN?'?parent=pages':'');
  }).catch(e=>{if(!disposed&&iframe===next){clearTimeout(timer);status.textContent=e.message;reconnect.hidden=false;}});
 }
 reconnect.addEventListener('click',()=>{if(!disposed&&!reconnect.hidden)open(true);});
 open();
 return ()=>{disposed=true;clearTimeout(timer);window.removeEventListener('message',onMessage);iframe.remove();};
}
