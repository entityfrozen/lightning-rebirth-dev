export const APP_ORIGIN='https://chroma-staging.perissological.workers.dev';
export const PAGES_APP_ORIGIN='https://chroma-9gn.pages.dev';
export const NEW_PAGES_APP_ORIGIN='https://technowoglydocs.pages.dev';
export const BACKEND_BROWSER_ORIGIN='https://chroma-backend.perissological.workers.dev';
export const NETLIFY_BROWSER_ORIGIN='https://chroma-browser-staging.netlify.app';
export function versionOrigin(id){
 if(!/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id||''))return null;
 return 'https://'+id.slice(0,8).toLowerCase()+'-chroma-staging.perissological.workers.dev';
}
export function isBrowserOrigin(origin){return origin===BACKEND_BROWSER_ORIGIN||origin===NETLIFY_BROWSER_ORIGIN||/^https:\/\/[a-f0-9]{8}-chroma-staging\.perissological\.workers\.dev$/.test(origin);}
// Public DNS names only. Cloudflare's socket layer also rejects resolved
// private, loopback, and Cloudflare-owned IP ranges.
export function allowedHost(value){
 const host=String(value||'').toLowerCase().replace(/\.$/,'');
 if(host.length>253||!host.includes('.')||!host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))return false;
 // Reject IP literals (including abbreviated/numeric URL host forms) and
 // reserved local-use DNS suffixes. Outbound sockets remain on ports 80/443.
 if(!/[a-z]/.test(host.split('.').at(-1))||/(?:^|\.)(?:localhost|local|internal|lan|home|invalid|onion|test|example|arpa)$/.test(host))return false;
 if(host==='chroma-browser-staging.netlify.app'||host.endsWith('--chroma-browser-staging.netlify.app'))return false;
 if(['chroma-9gn.pages.dev','technowoglydocs.pages.dev'].some(domain=>host===domain||host.endsWith('.'+domain)))return false;
 if(host==='perissological.workers.dev'||host.endsWith('.perissological.workers.dev'))return false;
 return true;
}
export function parseAddress(value,engine='google'){
 const text=String(value??'').trim();
 if(!text)return null;
 const searches={google:'https://www.google.com/search?q=',bing:'https://www.bing.com/search?q=',duckduckgo:'https://duckduckgo.com/?q='};
 const search=()=>new URL((Object.hasOwn(searches,engine)?searches[engine]:searches.google)+encodeURIComponent(text));
 let url;
 try{
  if(/^[a-z][a-z\d+.-]*:/i.test(text)&&!/^https?:\/\//i.test(text))return null;
  url=/^https?:\/\//i.test(text)?new URL(text):(!/\s/.test(text)&&text.split('/')[0].includes('.')?new URL('https://'+text):search());
 }catch{return null;}
 return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password&&!url.port&&url.href.length<=4000?url.href:null;
}
export function allowedAddress(value){try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.port&&!u.username&&!u.password&&allowedHost(u.hostname);}catch{return false;}}
export function pushAddress(tab,url){if(tab.entries[tab.index]===url)return;tab.entries.splice(tab.index+1);tab.entries.push(url);if(tab.entries.length>100)tab.entries.shift();tab.index=tab.entries.length-1;tab.url=url;}
export function stepAddress(tab,delta){const index=tab.index+delta;if(index<0||index>=tab.entries.length)return false;tab.index=index;tab.url=tab.entries[index];return true;}

/** Resolve either an original website URL or an engine-rewritten URL. */
export function popupAddress(value,base,decode=()=>null,runtimeOrigin=''){
 if(typeof value!=='string'||!value.trim()||value.length>4000)return null;
 try{
  const raw=value.trim();
  const candidate=new URL(raw,base);
  const rewritten=runtimeOrigin?new URL(raw,runtimeOrigin):null;
  const decoded=decode(candidate.href)||(rewritten?.origin===runtimeOrigin?decode(rewritten.href):null);
  const url=decoded?new URL(decoded):candidate;
  if(url.origin===runtimeOrigin||!allowedAddress(url.href)||url.href.length>4000)return null;
  return url.href;
 }catch{return null;}
}
export function opensNewTab(target,event){
 const name=String(target||'').toLowerCase();
 return Boolean((name!==''&&!['_self','_parent','_top'].includes(name))||event?.button===1||event?.ctrlKey||event?.metaKey||event?.shiftKey);
}
const routedDocuments=new WeakSet();
export function routeWebsitePopups(win,{decode,base,onOpen,runtimeOrigin}){
 try{
  const doc=win.document;
  if(routedDocuments.has(doc))return;
  routedDocuments.add(doc);
  const resolve=value=>popupAddress(value,base(),decode,runtimeOrigin);
  const nativeOpen=win.open;
  win.open=function(url='',target='_blank',features=''){
   if(!opensNewTab(target||'_blank'))return Reflect.apply(nativeOpen,win,[url,target,features]);
   // No native window is created, and no opener or app credentials are exposed.
   if(win.navigator.userActivation&&!win.navigator.userActivation.isActive)return null;
   const destination=resolve(String(url??''));
   if(destination)onOpen(destination);
   return null;
  };
  const link=e=>{
   if(e.defaultPrevented||(e.type==='auxclick'?e.button!==1:e.button!==0))return;
   const a=e.composedPath().find(node=>node?.matches?.('a[href],area[href]'));
   if(!a||a.hasAttribute('download')||!opensNewTab(a.getAttribute('target')||doc.querySelector('base[target]')?.getAttribute('target'),e))return;
   const destination=resolve(a.href?.baseVal??a.href??a.getAttribute('href'));
   if(!destination)return;
   e.preventDefault();onOpen(destination);
  };
  doc.addEventListener('click',link);
  doc.addEventListener('auxclick',link);
  const attach=frame=>{try{const child=frame.contentWindow;const childBase=()=>decode(child.location.href)||base();routeWebsitePopups(child,{decode,base:childBase,onOpen,runtimeOrigin});}catch{}};
  doc.addEventListener('load',e=>{if(e.target?.matches?.('iframe,frame'))attach(e.target);},true);
  doc.querySelectorAll('iframe,frame').forEach(attach);
 }catch{/* Cross-origin or non-configurable frames retain their native sandbox restrictions. */}
}

// Public PostgREST API requests need these application-level headers.
// Keep credential-bearing compatibility scoped to the provider's REST origin.
const restHeaders=new Set(['accept-profile','content-profile','apikey','authorization','x-client-info','prefer','range-unit','x-supabase-api-version']);
export function isSupabaseRest(value){
 try{const url=new URL(value);return url.protocol==='https:'&&allowedAddress(url.href)&&/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)&&url.pathname.startsWith('/rest/v1/');}catch{return false;}
}
export function restRequestHeader(url,name){return isSupabaseRest(url)&&restHeaders.has(name.toLowerCase());}

/** Exact public signaling endpoints used by the supported application. */
export function isSupportedRealtime(value){
 try{
  const url=new URL(value);
  if(url.protocol!=='wss:'||url.port||url.username||url.password||url.hash||url.href.length>4000)return false;
  return (url.hostname==='nyjpzwbbwgycxmnlswze.supabase.co'&&url.pathname==='/realtime/v1/websocket')||
   (url.hostname==='0.peerjs.com'&&url.pathname==='/peerjs');
 }catch{return false;}
}

// Select only one of our two explicit app origins, never a caller-supplied URL.
export function browserParentOrigin(search){const parent=new URLSearchParams(search).get('parent');return parent==='new-pages'?NEW_PAGES_APP_ORIGIN:parent==='pages'?PAGES_APP_ORIGIN:APP_ORIGIN;}
