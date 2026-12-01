// Open from a direct click so ordinary popup controls remain effective.
// The wrapper contains only Chroma, and never transfers credentials.
import {APP_ORIGIN} from './browser-policy.js';
export function openEmbeddedTab(win=window){
 const tab=win.open('about:blank','_blank');
 if(!tab)throw Error('Your browser blocked the new tab. Allow popups for Chroma and try again.');
 try{
  const doc=tab.document;
  tab.opener=null;
  doc.title='Chroma';
  const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.append(viewport);
  const icon=doc.createElement('link');icon.rel='icon';icon.href=APP_ORIGIN+'/assets/chroma-tab.svg';icon.type='image/svg+xml';doc.head.append(icon);
  Object.assign(doc.documentElement.style,{width:'100%',height:'100%',background:'#101014'});
  Object.assign(doc.body.style,{margin:'0',width:'100%',height:'100%',overflow:'hidden'});
  const frame=doc.createElement('iframe');frame.title='Chroma';frame.src=APP_ORIGIN+'/';frame.referrerPolicy='no-referrer';frame.allowFullscreen=true;
  Object.assign(frame.style,{display:'block',width:'100%',height:'100%',border:'0'});
  doc.body.replaceChildren(frame);
  return tab;
 }catch(error){try{tab.close();}catch{}throw Error('Unable to open the embedded tab. Open Chroma directly instead.');}
}
