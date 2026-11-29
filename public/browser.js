import {engineRoute,engines} from './browser-engines.js';
const approved='https://example.com/';

const blockedHost=host=>{
 const h=host.toLowerCase().replace(/\.$/,'');
 return !h.includes('.')||h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.endsWith('.internal')||h.endsWith('.lan')||h.endsWith('.home.arpa')||/^[\d.]+$/.test(h)||h.includes(':');
};
export function resolveView(raw,ownOrigin=''){
 let url;try{url=new URL(raw);}catch{return {mode:'invalid'};}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return {mode:'invalid'};
 if(blockedHost(url.hostname)||url.origin===ownOrigin||url.hostname==='celestial-production-274f368a.up.railway.app')return {mode:'external',url:url.href};
 if(url.protocol!=='https:'||url.port)return {mode:'external',url:url.href};
 if(url.href===approved)return {mode:'preview',url:url.href};
 const host=url.hostname;
 if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(host)){
  const id=host==='youtu.be'?url.pathname.split('/')[1]:url.pathname==='/watch'?url.searchParams.get('v'):/^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname)?.[1];
  if(id&&/^[A-Za-z0-9_-]{11}$/.test(id))return {mode:'video',url:url.href,src:'https://www.youtube-nocookie.com/embed/'+id};
  return {mode:'external',url:url.href};
 }
 // Search and login pages use their normal browser navigation.
 if(/(^|\.)google\.[a-z.]+$/i.test(host)||host==='accounts.google.com')return {mode:'external',url:url.href};
 return {mode:'frame',url:url.href,src:url.href};
}

export function newNavigation(url){return {entries:[url],index:0};}
export function moveNavigation(state,direction){
 const next=state.index+direction;
 if(next<0||next>=state.entries.length)return null;
 state.index=next;return state.entries[next];
}
export function pushNavigation(state,url){
 if(state.entries[state.index]===url)return;
 state.entries.splice(state.index+1);state.entries.push(url);
 if(state.entries.length>50)state.entries.shift();
 state.index=state.entries.length-1;
}
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
function externalLink(url){const link=node('a','browser-external','Open externally ↗');link.href=url;link.target='_blank';link.rel='noopener noreferrer';return link;}
export function mountBrowser(stage,tab,api,preference='scramjet'){
 const shell=node('section','browser-viewport'),bar=node('div','browser-toolbar'),dot=node('span','browser-indicator'),hostname=node('span','browser-host',new URL(tab.url).hostname),state=node('span','browser-state',''),body=node('div','browser-body');
 bar.append(dot,hostname,state,externalLink(tab.url));shell.append(bar,body);stage.append(shell);
 const showMessage=(heading,description)=>{
  const panel=node('div','browser-message');panel.append(node('h2','',heading),node('p','',description));body.replaceChildren(panel);return panel;
 };
 let view=resolveView(tab.url,location.origin);
 const route=engineRoute(preference,view);
 const engineName=id=>engines.find(engine=>engine.id===id).name;
 const engineLabel=node('span','browser-engine-label',route.fallback?engineName(route.preferred)+' → Direct':engineName(route.actual));
 engineLabel.title=route.fallback?'Preferred engine unavailable for this address; using Direct.':'Active engine: '+engineName(route.actual);
 bar.insertBefore(engineLabel,state);
 if(route.actual==='direct'&&view.mode==='preview')view={...view,mode:'frame',src:view.url};
 if(view.mode==='invalid'||view.mode==='external'){
  state.textContent='Open in browser';dot.dataset.state='idle';
  const panel=showMessage('Open this website','This address needs a normal browser tab. Chroma does not override website embedding or network restrictions.');
  if(view.mode==='external')panel.append(externalLink(view.url));
  return;
 }
 if(view.mode==='frame'||view.mode==='video'){
  const frame=node('iframe','browser-frame');frame.title=new URL(view.url).hostname;
  frame.setAttribute('sandbox',view.mode==='video'?'allow-scripts allow-same-origin allow-presentation':'allow-scripts allow-forms');
  frame.referrerPolicy=view.mode==='video'?'strict-origin-when-cross-origin':'no-referrer';
  if(view.mode==='video'){frame.allow='encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;}
  const notice=node('div','browser-notice','If the website refuses to load here, open it in a normal browser tab.');
  notice.append(externalLink(view.url));
  state.textContent='Opening…';dot.dataset.state='loading';
  frame.addEventListener('load',()=>{if(!shell.isConnected)return;state.textContent=view.mode==='video'?'Video player':'Embedded view';dot.dataset.state='idle';});
  frame.src=view.src;body.classList.add('browser-live');body.replaceChildren(frame,notice);
  return;
 }
 state.textContent='Loading…';dot.dataset.state='loading';showMessage('Loading page','Connecting to VanilliaPXY');
 api('/api/browser/document?url='+encodeURIComponent(tab.url)).then(data=>{
  if(!shell.isConnected)return;
  const frame=node('iframe','browser-frame');frame.title=data.title;frame.setAttribute('sandbox','');frame.referrerPolicy='no-referrer';
  // Build the document from text nodes only. No upstream scripts, forms, links or event handlers are copied.
  const doc=document.implementation.createHTMLDocument(data.title);
  const meta=doc.createElement('meta');meta.httpEquiv='Content-Security-Policy';meta.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";doc.head.prepend(meta);
  const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.append(viewport);
  const style=doc.createElement('style');style.textContent='body{background:#eee;font:16px/1.55 system-ui,sans-serif;color:#202020;margin:0}main{max-width:600px;margin:12vh auto;padding:36px;background:white;border-radius:9px}h1{font-size:28px;margin:0 0 14px}p{margin:12px 0}@media(max-width:650px){main{margin:24px;padding:22px}}';doc.head.append(style);
  const main=doc.createElement('main'),title=doc.createElement('h1');title.textContent=data.title;main.append(title);
  for(const value of data.paragraphs){const p=doc.createElement('p');p.textContent=value;main.append(p);}
  doc.body.append(main);
  frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
  body.replaceChildren(frame);dot.dataset.state='ready';state.textContent='Loaded · passive preview';
 }).catch(error=>{if(!shell.isConnected)return;dot.dataset.state='error';state.textContent='Load failed';showMessage('Page unavailable',error.message);});
}
