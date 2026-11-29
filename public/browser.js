const approved='https://example.com/';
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
export function mountBrowser(stage,tab,api){
 const shell=node('section','browser-viewport'),bar=node('div','browser-toolbar'),dot=node('span','browser-indicator'),hostname=node('span','browser-host',new URL(tab.url).hostname),state=node('span','browser-state',''),body=node('div','browser-body');
 bar.append(dot,hostname,state,externalLink(tab.url));shell.append(bar,body);stage.append(shell);
 const showMessage=(heading,description)=>{
  const panel=node('div','browser-message');panel.append(node('h2','',heading),node('p','',description));body.replaceChildren(panel);return panel;
 };
 if(tab.url!==approved){
  state.textContent='External site';
  dot.dataset.state='idle';
  const panel=showMessage('This site opens externally','Embedded browsing is currently enabled for the approved Example Domain test page.');
  panel.append(externalLink(tab.url));
  const demo=node('button','browser-demo','Try the embedded page');
  demo.type='button';demo.onclick=()=>{tab.openApproved?.(approved);};panel.append(demo);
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
