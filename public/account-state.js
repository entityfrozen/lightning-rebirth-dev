import {defaults,normalizePreferences} from './preferences.js';
import {normalizeTabTitle,normalizeTabIcon} from './tab-appearance.js';
export const MAX_CLOAKER_PRESETS=12;
export const MAX_CLOAKER_PRESET_BYTES=240000;
export function normalizeCloakerPresets(raw){
 const out=[],seen=new Set();
 for(const item of (Array.isArray(raw)?raw:[]).slice(0,MAX_CLOAKER_PRESETS)){
  if(!item||typeof item.id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(item.id)||seen.has(item.id)||typeof item.name!=='string')continue;
  const name=item.name.replace(/[\u0000-\u001f\u007f-\u009f]/g,'').trim().slice(0,60);
  if(!name)continue;
  const preset={id:item.id,name,tabTitle:normalizeTabTitle(item.tabTitle),tabIcon:normalizeTabIcon(item.tabIcon)};
  if(new TextEncoder().encode(JSON.stringify([...out,preset])).length>MAX_CLOAKER_PRESET_BYTES)break;
  seen.add(item.id);out.push(preset);
 }
 return out;
}
export const accountDefaults=Object.freeze({...defaults,engine:'scramjet2',privacy:false,privacyMode:'default',tabTitle:'Chroma',tabIcon:'',cloakerPresets:Object.freeze([])});
export function normalizeAccountPreferences(raw){
 const privacyMode=['default','on','off'].includes(raw?.privacyMode)?raw.privacyMode:raw?.privacy===true?'on':'default';
 return {...normalizePreferences(raw),privacyMode,tabTitle:normalizeTabTitle(raw?.tabTitle),tabIcon:normalizeTabIcon(raw?.tabIcon),cloakerPresets:normalizeCloakerPresets(raw?.cloakerPresets),engine:['interstellar','scramjet2','scramjet','ultraviolet'].includes(raw?.engine)?raw.engine:'scramjet2',privacy:privacyMode==='on'};
}
export const channels=['general','announcements','help','off-topic','ai'];
export const initialWorkspace=()=>({tabs:[{id:'home',scene:'home',label:'Home'}],active:'home'});
const scenes=new Set(['home','browser','apps','ai','chat','cloaker','inbox','connections','settings','account','admin']);
function safeURL(value){
 if(typeof value!=='string'||value.length>4000)return null;
 try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&!url.port?url.href:null;}catch{return null;}
}
export function normalizeWorkspace(raw){
 const result=initialWorkspace(),seen=new Set(['home']);
 for(let item of (Array.isArray(raw?.tabs)?raw.tabs:[]).slice(0,20)){
  if(item?.scene==='roblox')item={...item,scene:'apps',label:'Apps'};
  if(!item||typeof item.id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(item.id)||seen.has(item.id)||!scenes.has(item.scene))continue;
  // Privileged views are reopened explicitly, not restored on login.
  if(item.scene==='admin'||item.scene==='account')continue;
  const tab={id:item.id,scene:item.scene,label:typeof item.label==='string'?item.label.slice(0,100):'New tab'};
  if(item.scene==='browser'){
   const url=safeURL(item.url);if(!url)continue;
   const original=Array.isArray(item.entries)?item.entries:[],at=Number.isInteger(item.index)?Math.max(0,Math.min(original.length-1,item.index)):original.length-1;
   const start=Math.max(0,Math.min(at-15,original.length-30)),entries=[];let index=-1;
   for(let i=start;i<Math.min(original.length,start+30);i++){const entry=safeURL(original[i]);if(entry){if(i===at&&entry===url)index=entries.length;entries.push(entry);}}
   if(index<0)index=entries.lastIndexOf(url);if(index<0){entries.push(url);index=entries.length-1;}
   tab.entries=entries;tab.index=index;tab.url=url;
  }
  if(JSON.stringify([...result.tabs,tab]).length>80000)break;
  result.tabs.push(tab);seen.add(tab.id);
 }
 result.active=seen.has(raw?.active)?raw.active:'home';return result;
}
export function normalizeDrafts(raw){
 const out={};for(const name of channels)if(typeof raw?.[name]==='string')out[name]=raw[name].slice(0,name==='ai'?4000:2000);
 for(const name of Object.keys(raw||{}).filter(k=>/^room-[a-f0-9-]{36}$/.test(k)).slice(0,28))if(typeof raw[name]==='string')out[name]=raw[name].slice(0,2000);
 for(const name of Object.keys(raw||{}).filter(k=>/^ai:[a-f0-9-]{36}$/.test(k)).slice(0,29))if(typeof raw[name]==='string')out[name]=raw[name].slice(0,4000);return out;
}
