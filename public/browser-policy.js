export const APP_ORIGIN='https://chroma-staging.perissological.workers.dev';
export function versionOrigin(id){
 if(!/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id||''))return null;
 return 'https://'+id.slice(0,8).toLowerCase()+'-chroma-staging.perissological.workers.dev';
}
export function isBrowserOrigin(origin){return /^https:\/\/[a-f0-9]{8}-chroma-staging\.perissological\.workers\.dev$/.test(origin);}
// Public DNS names only. Cloudflare's socket layer also rejects resolved
// private, loopback, and Cloudflare-owned IP ranges.
export function allowedHost(value){
 const host=String(value||'').toLowerCase().replace(/\.$/,'');
 if(host.length>253||!host.includes('.')||!host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))return false;
 // Reject IP literals (including abbreviated/numeric URL host forms) and
 // reserved local-use DNS suffixes. Outbound sockets remain on ports 80/443.
 if(!/[a-z]/.test(host.split('.').at(-1))||/(?:^|\.)(?:localhost|local|internal|lan|home|invalid|onion|test|example|arpa)$/.test(host))return false;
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
