import {PRISM_DEFAULTS,normalizePrismPreferences} from './prism-workspace.js';
// Device-local, account-scoped preferences. Unknown values are ignored.
export const defaults=Object.freeze({...PRISM_DEFAULTS,accent:'neutral',motion:true,reducedMotion:false,search:'google',chatDensity:'comfortable',chatSend:'enter',chatChannel:'general',chatMotion:'vivid',chatStyle:'bubbles',chatNotifications:true,aiSearch:true,aiMode:'instant'});
const choices={chatStyle:['bubbles','timeline'],chatMotion:['vivid','subtle','off'],aiMode:['instant','smart','ultra'],accent:['neutral','violet','ocean','mint','rose'],search:['google','bing','duckduckgo'],chatDensity:['comfortable','compact'],chatSend:['enter','button'],chatChannel:['general','announcements','help','off-topic']};
const key=id=>'chroma.preferences.v2.'+id;
export function normalizePreferences(raw){
 const result={...defaults};
 for(const name of Object.keys(defaults)){const value=raw?.[name];if(choices[name]?.includes(value)||(typeof defaults[name]==='boolean'&&typeof value==='boolean'))result[name]=value;}
 return {...result,...normalizePrismPreferences(raw)};
}
export function readPreferences(storage,id){
 try{
  const stored=storage.getItem(key(id));
  if(stored!==null)return normalizePreferences(JSON.parse(stored));
  return normalizePreferences({motion:storage.getItem('chroma.motion')!=='off'});
 }catch{return {...defaults};}
}
export function savePreferences(storage,id,values){
 try{storage.setItem(key(id),JSON.stringify(normalizePreferences(values)));return true;}catch{return false;}
}
export function applyPreferences(values,body=document.body){
 const p=normalizePreferences(values);
 delete body.dataset.theme;body.dataset.accent=p.accent;body.dataset.motion=p.reducedMotion?'reduced':'normal';body.dataset.chatDensity=p.chatDensity;body.dataset.chatMotion=p.chatMotion;body.dataset.chatStyle=p.chatStyle;
 return p;
}
