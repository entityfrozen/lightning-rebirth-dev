import {allowedHost} from './browser-policy.js';
export const DEFAULT_TAB_TITLE='Chroma';
export const BLANK_TAB_TITLE='\u3164';
export const DEFAULT_TAB_ICON='/assets/chroma-tab.svg';
// Locally bundled Simple Icons; no network request is required to choose one.
export const TAB_PRESETS=Object.freeze([{"title":"Google","domain":"google.com","icon":"/assets/tab-presets/google.svg"},{"title":"Wikipedia","domain":"wikipedia.org","icon":"/assets/tab-presets/wikipedia.svg"},{"title":"GitHub","domain":"github.com","icon":"/assets/tab-presets/github.svg"},{"title":"YouTube","domain":"youtube.com","icon":"/assets/tab-presets/youtube.svg"},{"title":"Reddit","domain":"reddit.com","icon":"/assets/tab-presets/reddit.svg"},{"title":"Spotify","domain":"spotify.com","icon":"/assets/tab-presets/spotify.svg"},{"title":"Discord","domain":"discord.com","icon":"/assets/tab-presets/discord.svg"},{"title":"Notion","domain":"notion.so","icon":"/assets/tab-presets/notion.svg"}]);
const presetIcons=new Set(TAB_PRESETS.map(p=>p.icon));
export function normalizeTabTitle(value){
 if(typeof value!=='string')return DEFAULT_TAB_TITLE;
 const clean=value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,80);
 // An intentionally space-only title is not a missing title.
 if(clean.length&&/^[ \u00a0]+$/.test(clean))return clean;
 return clean.trim()||DEFAULT_TAB_TITLE;
}
export function normalizeTabIcon(value){
 if(presetIcons.has(value))return value;
 if(typeof value!=='string'||value.length>66000)return '';
 const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match)return '';
 try{
  const raw=atob(match[1]);if(raw.length<45||raw.length>49152||btoa(raw)!==match[1])return '';
  if(raw.slice(0,8)!=='\x89PNG\r\n\x1a\n'||raw.slice(12,16)!=='IHDR')return '';
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
  const w=view.getUint32(16),h=view.getUint32(20);if(view.getUint32(8)!==13||!w||!h||w>128||h>128)return '';
  let i=8,hasData=false;while(i+12<=bytes.length){const size=view.getUint32(i),type=raw.slice(i+4,i+8);if(size>bytes.length-i-12)return '';i+=size+12;if(type==='IDAT'&&size)hasData=true;if(type==='IEND')return size===0&&i===bytes.length&&hasData?value:'';}
 }catch{}
 return '';
}
export function faviconDomain(value){
 if(typeof value!=='string'||value.length>2048)return null;
 const text=value.trim();
 if(!text||/[\s\\]/.test(text))return null;
 try{
  const url=new URL(/^https?:\/\//i.test(text)?text:'https://'+text);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||!allowedHost(url.hostname))return null;
  return url.hostname.toLowerCase().replace(/\.$/,'');
 }catch{return null;}
}
export function displayTabTitle(value){
 const title=normalizeTabTitle(value);
 return /^[ \u00a0]+$/.test(title)?BLANK_TAB_TITLE:title;
}
export function applyTabIcon(value,doc=document,origin=''){
 let link=doc.getElementById?.('chroma-tab-icon');
 if(!link){if(!doc.head||!doc.createElement)return false;link=doc.createElement('link');link.id='chroma-tab-icon';link.rel='icon';doc.head.append(link);}
 const icon=normalizeTabIcon(value),path=icon||DEFAULT_TAB_ICON,href=path.startsWith('data:')?path:origin+path;
 if((link.getAttribute?.('href')??link.href)!==href){link.type=path.startsWith('data:')?'image/png':'image/svg+xml';if(link.setAttribute)link.setAttribute('href',href);else link.href=href;}
 return true;
}
export function applyTabAppearance(p,doc=document){
 doc.title=displayTabTitle(p.tabTitle);applyTabIcon(p.tabIcon,doc);
}
