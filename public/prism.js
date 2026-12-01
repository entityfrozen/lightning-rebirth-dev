import {AI_MODES,resolveMode} from './ai-modes.js';
import {renderMarkdown,copyButton} from './prism-markdown.js';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const glyphs={send:'m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13',plus:'M12 5v14M5 12h14',globe:'M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',up:'M12 19V5m-6 6 6-6 6 6',down:'M12 5v14m-6-6 6 6 6-6',bolt:'m13 2-9 12h7l-1 8 10-12h-7z',brain:'M12 5a4 4 0 0 0-7 3 4 4 0 0 0-1 7 4 4 0 0 0 8 2V5Zm0 0a4 4 0 0 1 7 3 4 4 0 0 1 1 7 4 4 0 0 1-8 2M5 8l3 2m11-2-3 2M8 15l-2 1m10-1 2 1',spark:'m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z',code:'m9 6-6 6 6 6m6-12 6 6-6 6',pen:'m4 20 4-1 12-12-4-4L4 15zM13 6l4 4',book:'M12 6c-3-3-7-3-10-2v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Zm0 0v15'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',glyphs[name]);svg.append(path);return svg;}
function button(label,kind='prism-button',glyph){const b=el('button',null,kind);b.type='button';if(glyph)b.append(icon(glyph));if(label)b.append(el('span',label));return b;}
function mark(){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d','M24 4 44 37 24 44 4 37 24 4ZM24 4v40M4 37l20-13 20 13');p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.5');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;}
const modeIcons={instant:'bolt',smart:'brain',ultra:'spark'};
const modeDescriptions={instant:'Fast everyday answers',smart:'More deliberate reasoning',ultra:'For complex problems'};
const inflight=new Map();
export function mountAI(stage,api,user,preferences={},account={}){
 const section=el('section',null,'prism-shell'),head=el('header',null,'prism-header'),identity=el('div',null,'prism-identity'),logo=el('span',null,'prism-mark');
 logo.append(mark());logo.setAttribute('aria-label','Prism');logo.title='Prism';const selector=el('select',null,'prism-chat-select');selector.setAttribute('aria-label','Saved conversations');selector.disabled=true;
 identity.append(logo,selector);
 const reset=button('New chat','prism-button prism-new','plus');head.append(identity,reset);
 reset.title='Start a new conversation';
 const log=el('div',null,'prism-scroll'),thread=el('div',null,'prism-thread');log.append(thread);
 log.setAttribute('aria-label','Prism conversation');log.setAttribute('tabindex','0');
 const dock=el('div',null,'prism-dock'),notice=el('div','Loading your conversation…','prism-notice'),form=el('form',null,'prism-composer'),input=el('textarea');
 notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 input.placeholder='Ask anything…';input.setAttribute('aria-label',input.placeholder);input.maxLength=4000;input.rows=1;input.value='';
 const toolbar=el('div',null,'prism-toolbar'),controlsLeft=el('div',null,'prism-tools'),modeWrap=el('div',null,'prism-mode-wrap'),modeButton=button('','prism-button prism-mode-button'),modeMenu=el('div',null,'prism-mode-menu');modeMenu.hidden=true;
 modeButton.setAttribute('aria-label','Reasoning mode');modeButton.setAttribute('aria-expanded','false');
 const search=button('Web','prism-button prism-web','globe');search.setAttribute('aria-label','Search the web');search.append(el('span',null,'prism-switch'));
 const send=button('','prism-send','send');send.type='submit';send.setAttribute('aria-label','Send message');
 const footer=el('p','Ai can make mistakes','prism-disclaimer');
 const jump=button('Latest','prism-button prism-jump','down');jump.hidden=true;
 controlsLeft.append(modeWrap,search);modeWrap.append(modeButton,modeMenu);toolbar.append(controlsLeft,send);form.append(input,toolbar);dock.append(jump,notice,form,footer);const workspace=el('div',null,'prism-workspace');workspace.append(log,dock);section.append(head,workspace);stage.append(section);
 let chat='ai',chats=[],history=[],revision=null,busy=false,loaded=false,available=false,searchAvailable=false,webEnabled=preferences.aiSearch!==false,selectedMode=resolveMode(preferences.aiMode),pendingLabel='';
 const scrollBottom=()=>{log.scrollTop=log.scrollHeight;};
 function resizeInput(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,160)+'px';}
 function showMenu(open){modeMenu.hidden=!open;modeButton.setAttribute('aria-expanded',String(open));}
 function updateMode(){modeButton.replaceChildren(icon(modeIcons[selectedMode]),el('span',AI_MODES[selectedMode].label),el('span','⌄','prism-chevron'));for(const b of modeMenu.children)b.setAttribute('aria-pressed',String(b.dataset.mode===selectedMode));}
 for(const [id,config] of Object.entries(AI_MODES)){
  const b=button('','prism-mode-option',modeIcons[id]),copy=el('span');copy.append(el('strong',config.label),el('small',modeDescriptions[id]));b.append(copy);b.dataset.mode=id;b.onclick=()=>{selectedMode=id;updateMode();showMenu(false);account.updatePreferences?.({aiMode:id});modeButton.focus();};modeMenu.append(b);
 }
 modeButton.onclick=()=>{const open=modeMenu.hidden;showMenu(open);if(open)modeMenu.querySelector('[aria-pressed=true]')?.focus();};modeWrap.addEventListener('focusout',e=>{if(!modeWrap.contains(e.relatedTarget))showMenu(false);});modeWrap.addEventListener('keydown',e=>{if(e.key==='Escape'){showMenu(false);modeButton.focus();}else if(!modeMenu.hidden&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const options=[...modeMenu.children],index=options.indexOf(document.activeElement);const next=e.key==='Home'?0:e.key==='End'?options.length-1:(index+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next]?.focus();}});
 search.onclick=()=>{if(!searchAvailable||busy)return;webEnabled=!webEnabled;updateControls();account.updatePreferences?.({aiSearch:webEnabled});};
 function updateControls(){
  send.disabled=busy||!loaded||!available||!input.value.trim();reset.disabled=busy||!loaded;selector.disabled=busy||!loaded;modeButton.disabled=busy;search.disabled=busy||!searchAvailable;
  search.setAttribute('aria-pressed',String(webEnabled&&searchAvailable));search.querySelector('span').textContent='Web';search.title=searchAvailable?(webEnabled?'Web search enabled':'Web search disabled'):'Web search is not configured';
  if(busy)showMenu(false);resizeInput();
 }
 function renderWelcome(){
  const hero=el('div',null,'prism-welcome'),logo=el('img',null,'prism-welcome-logo');
  logo.src='/assets/prism-blossom.svg';logo.alt='OpenAI blossom';logo.width=112;logo.height=112;
  hero.append(logo);thread.append(hero);
 }
 let displayedChat=null,displayedKeys=new Set();
 function draw(force=false){
  const near=log.scrollHeight-log.scrollTop-log.clientHeight<100,oldTop=log.scrollTop;
  thread.replaceChildren();section.classList.toggle('prism-empty',history.length===0&&!busy&&loaded);
  if(!history.length&&!busy&&loaded)renderWelcome();
  const nextKeys=new Set();if(displayedChat!==chat){displayedKeys.clear();displayedChat=chat;}
  for(const [index,item] of history.entries()){
   const message=el('article',null,'prism-message '+(item.role==='user'?'user':'assistant'));const key=index+':'+item.role+':'+item.content;nextKeys.add(key);if(!displayedKeys.has(key)){message.classList.add('prism-arrival');message.style.setProperty('--enter-delay',Math.min(index,5)*32+'ms');}
   if(item.role==='user'){message.append(el('div',item.content,'prism-user-bubble'));thread.append(message);continue;}
   const avatar=el('span',null,'prism-avatar');avatar.append(mark());const content=el('div',null,'prism-answer'),meta=el('div',null,'prism-meta');meta.append(el('strong','Prism'));if(item.mode)meta.append(el('span',AI_MODES[resolveMode(item.mode)].label,'prism-mode-tag'));const prose=el('div',null,'prism-prose');renderMarkdown(prose,item.content,item.sources||[],{hideCitations:true});content.append(meta,prose);

   const actions=el('div',null,'prism-response-actions');actions.append(copyButton(item.content,'Copy response'));content.append(actions);message.append(avatar,content);thread.append(message);
  }
  displayedKeys=nextKeys;
  if(busy){const waiting=el('div',null,'prism-thinking'),avatar=el('span',null,'prism-avatar');avatar.append(mark());const dots=el('span',null,'prism-dots');for(let i=0;i<3;i++)dots.append(el('i'));waiting.append(avatar,dots,el('span',pendingLabel||'Working on it…'));thread.append(waiting);}
  if(force||near)scrollBottom();else log.scrollTop=oldTop;
  jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;
 }
 log.addEventListener('scroll',()=>{jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;});jump.onclick=scrollBottom;
 function updateSelector(){selector.replaceChildren();for(const item of chats){const option=el('option',item.title);option.value=item.id;selector.append(option);}selector.value=chat;}
 function applyChat(data,restoreDraft=true){chat=data.chat;chats=data.chats;history=data.messages;revision=data.revision;loaded=true;updateSelector();if(restoreDraft)input.value=account.drafts?.[chat]||'';if(section.isConnected)draw(true);}
 async function load(){applyChat(await api('/api/account/ai'));}
 async function initialize(){
  const pending=inflight.get(user.id);if(pending){busy=true;pendingLabel='Finishing your previous request…';updateControls();draw(true);try{await pending;}catch{}busy=false;if(!section.isConnected)return;input.value=account.drafts?.[chat]||'';}
  try{const [,status]=await Promise.all([load(),api('/api/ai/status')]);if(!section.isConnected)return;available=status.ai;searchAvailable=status.search;notice.textContent=available?'':'Prism is not configured yet. Contact an administrator.';}
  catch(e){if(!section.isConnected)return;notice.replaceChildren(el('span',e.message));const retry=button('Retry','prism-button');retry.onclick=()=>{retry.disabled=true;notice.textContent='Connecting…';initialize();};notice.append(retry);}finally{if(section.isConnected){updateControls();draw(true);}}
 }
 async function changeChat(action,target){
  if(busy||!loaded)return;
  account.saveDraft?.(chat,input.value);busy=true;updateControls();notice.textContent='';
  try{applyChat(await api('/api/account/ai',{action,chat:target}));}
  catch(e){notice.textContent=e.message;updateSelector();}
  finally{busy=false;updateControls();draw(true);}
 }
 reset.onclick=()=>changeChat('create');
 selector.onchange=()=>changeChat('select',selector.value);
 input.addEventListener('input',()=>{account.saveDraft?.(chat,input.value);updateControls();});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();if(!send.disabled)form.requestSubmit();}});
 form.onsubmit=async e=>{
  e.preventDefault();const content=input.value.trim();if(!content||busy||!available||!loaded||inflight.has(user.id))return;
  busy=true;history.push({role:'user',content});input.value='';account.saveDraft?.(chat,content);
  const mode=selectedMode;pendingLabel=mode==='instant'?'Responding…':'Thinking…';notice.textContent='';updateControls();draw(true);
  const request=(async()=>{
   try{const result=await api('/api/ai',{content,revision,chat,search:searchAvailable&&webEnabled,mode});history=result.messages;revision=result.revision;chats=result.chats;updateSelector();if((account.drafts?.[chat]||'').trim()===content)account.saveDraft?.(chat,'');notice.textContent=result.truncated?'Response reached its token limit. Ask Prism to continue.':'';}
   catch(err){history.pop();if(!input.value)input.value=content;if(section.isConnected||!(account.drafts?.[chat]||'').trim())account.saveDraft?.(chat,input.value);notice.textContent=err.message;try{await load();}catch{}}
  })();
  inflight.set(user.id,request);
  try{await request;}finally{if(inflight.get(user.id)===request)inflight.delete(user.id);busy=false;if(section.isConnected){updateControls();draw();if(!matchMedia('(pointer:coarse)').matches)input.focus();}}
 };
 updateMode();updateControls();draw(true);initialize();
}
