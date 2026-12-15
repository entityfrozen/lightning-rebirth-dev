// Open from a direct click so ordinary popup controls remain effective.
// The wrapper contains only Chroma, and never transfers credentials.
import {APP_ORIGIN,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN} from './browser-policy.js';
import {displayTabTitle,applyTabIcon} from './tab-appearance.js';
const origins=new Set([APP_ORIGIN,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN]);
const frameId='chroma-embedded-app';

// Only update the blank wrapper created by our own launcher. Never alter an
// external site's title, even if that site embeds Chroma.
export function syncEmbeddedAppearance(preferences,win=window){
 try{
  if(win===win.top||win.parent!==win.top||!origins.has(win.origin))return false;
  const wrapper=win.parent;
  if(wrapper.origin!==win.origin||wrapper.location.href!=='about:blank')return false;
  const frame=wrapper.document.getElementById(frameId);
  if(!frame||frame!==win.frameElement||frame.contentWindow!==win)return false;
  wrapper.document.title=displayTabTitle(preferences.tabTitle);
  if(Object.hasOwn(preferences,'tabIcon'))applyTabIcon(preferences.tabIcon,wrapper.document,win.origin);
  return true;
 }catch{return false;}
}
export function syncEmbeddedTitle(title,win=window){return syncEmbeddedAppearance({tabTitle:title},win);}
export function openEmbeddedTab(win=window,preferences={}){
 const tab=win.open('about:blank','_blank');
 if(!tab)throw Error('Your browser blocked the new tab. Allow popups for Chroma and try again.');
 try{
  const doc=tab.document;
  tab.opener=null;
  const origin=origins.has(win.origin)?win.origin:APP_ORIGIN;
  doc.title=displayTabTitle(preferences.tabTitle);
  const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.append(viewport);
  applyTabIcon(preferences.tabIcon,doc,origin);
  Object.assign(doc.documentElement.style,{width:'100%',height:'100%',background:'#101014'});
  Object.assign(doc.body.style,{margin:'0',width:'100%',height:'100%',overflow:'hidden'});
  const frame=doc.createElement('iframe');frame.id=frameId;frame.title='Chroma';frame.src=origin+'/';frame.referrerPolicy='no-referrer';frame.allow='fullscreen';
  Object.assign(frame.style,{display:'block',width:'100%',height:'100%',border:'0'});
  doc.body.replaceChildren(frame);
  return tab;
 }catch(error){try{tab.close();}catch{}throw Error('Unable to open the embedded tab. Open Chroma directly instead.');}
}
