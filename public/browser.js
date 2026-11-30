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
function externalLink(url,label='Open in browser ↗'){
 const a=node('a','browser-external',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
export function mountBrowser(stage,tab){
 const shell=node('section','browser-viewport'),bar=node('div','browser-toolbar'),dot=node('span','browser-indicator'),host=node('span','browser-host',new URL(tab.url).hostname),status=node('span','browser-state'),body=node('div','browser-body');
 host.title=tab.url;status.setAttribute('role','status');
 bar.append(dot,host,status,externalLink(tab.url));shell.append(bar,body);stage.append(shell);
 const view=resolveView(tab.url,location.origin);
 const showMessage=(heading,description)=>{
  const panel=node('div','browser-message');panel.append(node('h2','',heading),node('p','',description));
  body.replaceChildren(panel);return panel;
 };
 if(view.mode==='invalid'||view.mode==='external'){
  status.textContent='External';dot.dataset.state='idle';
  const panel=showMessage('Open in your browser','This address is not available as an embedded page. Continue in a normal browser tab.');
  if(view.mode==='external')panel.append(externalLink(view.url,'Continue ↗'));
  return;
 }
 const frame=node('iframe','browser-frame');
 frame.title=new URL(view.url).hostname;
 frame.setAttribute('sandbox',view.mode==='video'?'allow-scripts allow-same-origin allow-presentation':'allow-scripts allow-forms');
 frame.referrerPolicy=view.mode==='video'?'strict-origin-when-cross-origin':'no-referrer';
 if(view.mode==='video'){frame.allow='encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;}
 const notice=node('div','browser-notice');
 const hint=node('span','','Some websites do not permit embedding.');const retry=node('button','browser-retry','Reload');
 retry.type='button';
 notice.append(hint,retry,externalLink(view.url));
 let timer;
 function opening(){
  clearTimeout(timer);status.textContent='Opening…';dot.dataset.state='loading';hint.textContent='Waiting for the website…';
  timer=setTimeout(()=>{if(!shell.isConnected)return;status.textContent='Waiting';dot.dataset.state='idle';hint.textContent='Taking a while? Try opening the website in your browser.';},12000);
 }
 frame.addEventListener('load',()=>{clearTimeout(timer);if(!shell.isConnected)return;status.textContent=view.mode==='video'?'Video embed':'Embedded page';dot.dataset.state='idle';hint.textContent='The embedded page controls its own navigation. If it is unavailable, open the original address.';});
 retry.onclick=()=>{opening();frame.src=view.src||view.url;};
 body.classList.add('browser-live');body.replaceChildren(frame,notice);opening();frame.src=view.src||view.url;
}
