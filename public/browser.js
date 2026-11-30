import {APP_ORIGIN,isBrowserOrigin,publicAddress} from './browser-policy.js';
export function parseAddress(value){
 const text=String(value??'').trim();
 if(!text)return null;
 const search=()=> 'https://www.google.com/search?q='+encodeURIComponent(text);
 const scheme=/^[a-z][a-z\d+.-]*:/i.test(text);
 const hostPort=/^[\w.-]+:\d+(?:[/?#]|$)/.test(text);
 if(scheme&&!hostPort&&!/^https?:\/\//i.test(text))return null;
 if(/\s/.test(text))return scheme&&!hostPort?null:search();
 try{
  const url=new URL(/^https?:\/\//i.test(text)?text:'https://'+text);
  if(url.username||url.password||!['https:','http:'].includes(url.protocol))return null;
  if(/^https?:\/\//i.test(text)||hostPort||url.hostname.includes('.'))return url.href;
 }catch{if(scheme)return null;}
 return search();
}


const blockedHost=host=>{
 const h=host.toLowerCase().replace(/\.$/,'');
 return !h.includes('.')||h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.endsWith('.internal')||h.endsWith('.lan')||h.endsWith('.home.arpa')||/^[\d.]+$/.test(h)||h.includes(':');
};
export function resolveView(raw,ownOrigin=''){
 let url;try{url=new URL(raw);}catch{return {mode:'invalid'};}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return {mode:'invalid'};
 if(blockedHost(url.hostname)||url.origin===ownOrigin||url.hostname==='celestial-production-274f368a.up.railway.app')return {mode:'external',url:url.href};
 if(url.protocol!=='https:'||url.port)return {mode:'external',url:url.href};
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
function externalLink(url,label='Open in browser ↗'){const a=node('a','browser-external',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function control(label){const b=node('button','browser-control',label);b.type='button';return b;}
export function chooseBrowserEngine(url,origin=APP_ORIGIN){
 const view=resolveView(url,origin);
 if(view.mode==='video'||view.mode==='invalid')return view.mode;
 if(origin===APP_ORIGIN&&publicAddress(url))return 'scramjet';
 return view.mode==='frame'?'direct':'external';
}
export function mountBrowser(stage,tab,{direct=false,engine='scramjet'}={}){
 const view=resolveView(tab.url,location.origin);
 const preferred=direct||engine==='direct'?'direct':'scramjet';
 const selected=preferred==='scramjet'?chooseBrowserEngine(tab.url,location.origin):view.mode==='frame'?'direct':view.mode;
 const shell=node('section','browser-viewport browser-v2'),bar=node('header','browser-toolbar browser-v2-toolbar'),dot=node('span','browser-indicator'),identity=node('div','browser-identity'),host=node('span','browser-host',new URL(tab.url).hostname),status=node('span','browser-state'),tools=node('div','browser-v2-tools'),body=node('div','browser-body browser-v2-body');
 host.title=tab.url;status.setAttribute('role','status');identity.append(host,status);
 const select=node('select','browser-v2-select');select.setAttribute('aria-label','Browser engine');for(const [id,label] of [['scramjet','Scramjet 2.1.0'],['direct','Direct']]){const option=node('option','',label);option.value=id;select.append(option);}select.value=preferred;
 const reload=control('Reload'),copy=control('Copy link'),open=externalLink(tab.url,'Open ↗');tools.append(select,reload,copy,open);bar.append(dot,identity,tools);shell.append(bar,body);stage.append(shell);
 let cleanup=()=>{};
 const reopen=(mode=preferred)=>{cleanup();shell.remove();mountBrowser(stage,tab,{engine:mode});};reload.onclick=()=>reopen();select.onchange=()=>reopen(select.value);
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(tab.url);copy.textContent='Copied';}catch{copy.textContent='Could not copy';}};
 function setState(label,state){status.textContent=label;dot.dataset.state=state;}
 function panel(title,description,detail=''){
  const box=node('div','browser-v2-card');box.append(node('span','browser-v2-kicker',new URL(tab.url).hostname),node('h2','',title),node('p','',description));
  if(detail)box.append(node('p','browser-v2-detail',detail));const actions=node('div','browser-v2-actions');box.append(actions);body.replaceChildren(box);return {box,actions};
 }
 function failure(message){
  cleanup();setState('Unavailable','error');
  const isRedirect=/redirect is outside|not enabled|destination is not enabled/i.test(message);
  const {box,actions}=panel(isRedirect?'This page redirected':'Couldn’t load this page',isRedirect?'The site redirected to an address unavailable in the embedded viewer. You can open the original page in your browser.':'Try reloading, or open the original page in your browser.',message);
  const retry=control('Try again');retry.onclick=()=>reopen();actions.append(retry,externalLink(tab.url,'Open website ↗'));
  const url=new URL(tab.url),query=url.hostname==='www.google.com'&&url.pathname==='/search'?url.searchParams.get('q'):null;
  if(query){const search=control('Search with Chroma');search.onclick=async()=>{search.disabled=true;const result=node('div','browser-v2-results');box.append(result);result.textContent='Searching…';try{const r=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:query.slice(0,500)})}),data=await r.json();if(!r.ok)throw Error(data.error||'Search unavailable');result.replaceChildren();for(const item of data.results){const link=externalLink(item.url,item.title);const row=node('article','browser-v2-result');row.append(link,node('p','',item.content));result.append(row);}if(!data.results.length)result.textContent='No results found.';}catch(e){result.textContent=e.message;}finally{search.disabled=false;}};actions.append(search);}
 }
 if(selected==='invalid'||selected==='external'){
  setState('External navigation','idle');const {actions}=panel('Open in your browser','This address is not available as an embedded page.');if(view.mode!=='invalid')actions.append(externalLink(tab.url,'Continue ↗'));return;
 }
 const frame=node('iframe','browser-frame browser-v2-frame');frame.title=new URL(tab.url).hostname;
 if(selected!=='scramjet'){
  frame.setAttribute('sandbox',selected==='video'?'allow-scripts allow-same-origin allow-presentation':'allow-scripts allow-forms');frame.referrerPolicy=selected==='video'?'strict-origin-when-cross-origin':'no-referrer';
  if(selected==='video'){frame.allow='encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;}
  setState('Opening…','loading');const hint=node('div','browser-v2-foot','Some sites restrict embedding. Use Open if the page is unavailable.');
  frame.addEventListener('load',()=>{if(shell.isConnected)setState(selected==='video'?'Video embed':'Direct frame','idle');});
  body.replaceChildren(frame,hint);frame.src=view.src||view.url;return;
 }
 frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms');frame.referrerPolicy='no-referrer';frame.hidden=true;
 const loading=panel('Opening page','Starting the Scramjet runtime.');loading.box.classList.add('browser-v2-loading');body.append(frame);setState('Connecting','loading');
 const abort=new AbortController();let timer,observer,receive,ready=false;
 cleanup=()=>{abort.abort();clearTimeout(timer);observer?.disconnect();if(receive)window.removeEventListener('message',receive);};
 observer=new MutationObserver(()=>{if(!shell.isConnected)cleanup();});observer.observe(document.body,{childList:true,subtree:true});
 timer=setTimeout(()=>{if(shell.isConnected)failure('The browser runtime did not respond in time.');},35000);
 async function start(){
  const r=await fetch('/api/browser/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:abort.signal}),session=await r.json();
  if(!r.ok)throw Error(session.error||'Browser session unavailable');if(!isBrowserOrigin(session.origin))throw Error('Invalid runtime origin');if(!shell.isConnected||abort.signal.aborted)return;
  receive=event=>{
   if(event.origin!==session.origin||event.source!==frame.contentWindow)return;
   if(event.data?.type==='chroma-browser-ready'&&!ready){ready=true;setState('Opening…','loading');frame.contentWindow.postMessage({type:'chroma-browser-open',url:tab.url,ticket:session.ticket},session.origin);}
   else if(event.data?.type==='chroma-browser-status'){
    if(event.data.state==='loaded'){clearTimeout(timer);loading.box.remove();frame.hidden=false;setState('Scramjet · loaded','ready');}
    else if(event.data.state==='error')failure(String(event.data.message||'Page unavailable').slice(0,240));
    else setState('Opening…','loading');
   }
  };
  window.addEventListener('message',receive);frame.src=session.origin+'/browser-lab/';
 }
 start().catch(e=>{if(shell.isConnected&&!abort.signal.aborted)failure(e.message);});
}
