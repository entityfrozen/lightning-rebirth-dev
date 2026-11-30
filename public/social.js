import {brandAI} from './ai-brand.js';
import {AI_MODES,resolveMode} from './ai-modes.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,cls='chroma-action')=>{const b=el('button',text,cls);b.type='button';return b;};
const roleName=r=>({user:'Member',admin:'Admin',moderator:'Moderator',community_manager:'Community manager',account_manager:'Account manager',support_agent:'Support'})[r]||'Member';
function shell(stage,title,subtitle){
 const section=el('section',null,'social-shell'),head=el('header',null,'social-head'),body=el('div',null,'social-body');
 head.append(el('h1',title),el('p',subtitle));section.append(head,body);stage.append(section);return {section,head,body};
}
function composer(placeholder,sendMode='enter'){
 const form=el('form',null,'social-composer'),input=el('textarea'),send=el('button','Send','chroma-action');
 input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);input.rows=2;input.required=true;send.type='submit';
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&sendMode==='enter'&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();form.requestSubmit();}});
 form.append(input,send);return {form,input,send};
}
function sourceLink(source){
 const link=el('a',source.title||source.url,'social-source');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';return link;
}
export function mountAI(stage,api,user,preferences={},account={}){
 const {section,head,body}=shell(stage,'Prism','Your AI assistant, built into Chroma.');brandAI(head.querySelector('h1'));
 const tools=el('div',null,'social-tools'),toggle=el('input'),label=el('label',' Search the web'),reset=button('New conversation','chroma-action secondary');
 const mode=el('select',null,'ai-mode-select');mode.setAttribute('aria-label','Reasoning mode');for(const [id,config] of Object.entries(AI_MODES)){const opt=el('option',config.label);opt.value=id;mode.append(opt);}mode.value=resolveMode(preferences.aiMode);
 toggle.type='checkbox';toggle.checked=preferences.aiSearch!==false;label.prepend(toggle);tools.append(mode,label,reset);head.append(tools);
 const log=el('div',null,'social-log'),notice=el('p','Loading your conversation…','social-notice'),{form,input,send}=composer('Ask Prism anything…');input.maxLength=4000;input.value=account.drafts?.ai||'';
 body.append(log,notice,form);let history=[],revision=null,busy=false,available=false,loaded=false;
 const controls=()=>{send.disabled=busy||!loaded||!available;reset.disabled=busy||!loaded;mode.disabled=busy;};
 function draw(){
  log.replaceChildren();
  if(!history.length){const welcome=el('div',null,'social-empty');welcome.append(el('h2','What are you working on?'),el('p','Ask Prism a question or enable web search for current information.'));log.append(welcome);}
  for(const item of history){const msg=el('article',null,'social-message '+item.role);msg.append(el('strong',item.role==='user'?'You':'Prism'+(item.mode?' · '+AI_MODES[resolveMode(item.mode)].label:'')),el('p',item.content));if(item.sources?.length){const refs=el('div',null,'social-sources');for(const s of item.sources)refs.append(sourceLink(s));msg.append(refs);}log.append(msg);}
  log.scrollTop=log.scrollHeight;
 }
 async function load(){const data=await api('/api/account/ai');history=data.messages;revision=data.revision;loaded=true;if(section.isConnected)draw();}
 controls();
 Promise.all([load(),api('/api/ai/status')]).then(([,x])=>{if(!section.isConnected)return;available=x.ai;toggle.disabled=!x.search;if(!x.search)toggle.checked=false;label.title=x.search?'':'Web search is not configured';notice.textContent=available?'':'Prism is not configured yet. Contact an administrator.';controls();}).catch(e=>{notice.textContent=e.message;controls();});
 mode.onchange=()=>account.updatePreferences?.({aiMode:resolveMode(mode.value)});
 toggle.onchange=()=>account.updatePreferences?.({aiSearch:toggle.checked});
 input.oninput=()=>account.saveDraft?.('ai',input.value);
 reset.onclick=async()=>{if(busy||!loaded||!confirm('Start over? This clears your saved Prism conversation across devices.'))return;busy=true;controls();try{const result=await api('/api/account/ai',{action:'reset',revision});history=result.messages;revision=result.revision;notice.textContent='';draw();}catch(e){notice.textContent=e.message;}finally{busy=false;controls();}};
 form.onsubmit=async e=>{e.preventDefault();const content=input.value.trim();if(!content||busy||!available||!loaded)return;
  busy=true;controls();history.push({role:'user',content});input.value='';draw();const selectedMode=resolveMode(mode.value);notice.textContent=selectedMode==='instant'?'Responding…':selectedMode==='smart'?'Thinking…':'Reasoning deeply…';
  try{const result=await api('/api/ai',{content,revision,search:toggle.checked,mode:selectedMode});history=result.messages;revision=result.revision;if((account.drafts?.ai||'').trim()===content)account.saveDraft?.('ai','');notice.textContent=result.truncated?'Response reached its token limit. Ask Prism to continue.':'';}
  catch(err){history.pop();if(!input.value)input.value=content;if(section.isConnected||!(account.drafts?.ai||'').trim())account.saveDraft?.('ai',input.value);notice.textContent=err.message;try{await load();}catch{}}
  finally{busy=false;controls();if(section.isConnected){draw();input.focus();}}
 };
}
const channelNames=['announcements','general','help','off-topic'];
const staffRoles=new Set(['moderator','community_manager','admin']);
function messageText(value,username){
 const p=el('p'),pattern=/(^|[^a-zA-Z0-9_@])(@[a-zA-Z0-9_]{3,20})(?![a-zA-Z0-9_])/g;
 let last=0;for(const match of value.matchAll(pattern)){const start=match.index+match[1].length;p.append(document.createTextNode(value.slice(last,start)));const tag=el('span',match[2],'mention'+(match[2].slice(1).toLowerCase()===username.toLowerCase()?' mention-me':''));p.append(tag);last=start+match[2].length;}p.append(document.createTextNode(value.slice(last)));return p;
}
export function mountChat(stage,api,user,preferences={},account={}){
 const {section,head,body}=shell(stage,'Community','');
 section.classList.add('community-shell');
 const layout=el('div',null,'community-layout'),nav=el('nav',null,'community-nav'),main=el('div',null,'community-main');
 const roomTitle=el('h2','# general'),roomDescription=el('p','The place to hang out.'),roomHeader=el('div',null,'community-room-head');
 roomHeader.append(roomTitle,roomDescription);
 const log=el('div',null,'social-log'),notice=el('p',null,'social-notice'),suggestions=el('div',null,'mention-suggestions'),{form,input,send}=composer('Message #general',preferences.chatSend);
 input.maxLength=2000;suggestions.hidden=true;log.setAttribute('aria-label','Messages');log.setAttribute('role','log');log.setAttribute('aria-live','off');
 let channel='general',signature='',loading=false,generation=0,memberRequest=0,typingTimer,unread=0,focusMessage=null;
 const inbox=button('Inbox','community-nav-item inbox-nav'),badge=el('span','0','inbox-count');badge.hidden=true;inbox.append(badge);nav.append(inbox,el('div','Channels','community-nav-label'));
 const buttons=new Map([['inbox',inbox]]);
 for(const name of channelNames){const b=button((name==='announcements'?'◈  ':'#  ')+name,'community-nav-item');buttons.set(name,b);nav.append(b);}
 const markAll=button('Mark all as read','chroma-action secondary');markAll.hidden=true;roomHeader.append(markAll);
 const footer=el('div',null,'community-footer');const jump=button('↓ Latest messages','community-jump');jump.hidden=true;jump.onclick=()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;};footer.append(jump,suggestions,notice,form);log.addEventListener('scroll',()=>{jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;});main.append(roomHeader,log,footer);layout.append(nav,main);body.append(layout);
 const key=()=>channel;
 const drafts={get:name=>account.drafts?.[name],set:(name,value)=>account.saveDraft?.(name,value),delete:name=>account.saveDraft?.(name,'')};
 const setUnread=n=>{unread=n;badge.hidden=!n;badge.textContent=n>99?'99+':String(n);};
 function pick(name,messageId=null){
  if(generation>0&&channel!=='inbox')drafts.set(key(),input.value);channel=name;generation++;signature='';focusMessage=messageId;memberRequest++;suggestions.hidden=true;
  for(const [id,b] of buttons)b.classList.toggle('active',id===name);
  roomTitle.textContent=name==='inbox'?'Inbox':(name==='announcements'?'Announcements':'# '+name);
  roomDescription.textContent=name==='inbox'?'Your mentions and community updates.':name==='announcements'?'Updates from the Chroma team.':name==='help'?'Ask a question or lend a hand.':name==='off-topic'?'Anything else goes here.':'The place to hang out.';
  markAll.hidden=name!=='inbox';form.hidden=name==='inbox'||(name==='announcements'&&!staffRoles.has(user.role));input.value=drafts.get(key())||'';input.placeholder='Message #'+name+' · @ to mention';input.setAttribute('aria-label',input.placeholder);
  log.replaceChildren();notice.textContent='';refresh();
 }
 for(const [name,b] of buttons)b.onclick=()=>pick(name);
 function replyTo(username){if(channel==='inbox'||form.hidden)return;input.value+=(input.value&&!/\s$/.test(input.value)?' ':'')+'@'+username+' ';drafts.set(key(),input.value);input.focus();}
 async function read(item){try{await api('/api/inbox/read',{id:item.id});signature='';await refreshInboxCount();}catch(e){notice.textContent=e.message;}}
 async function refreshInboxCount(){try{const data=await api('/api/inbox');if(section.isConnected)setUnread(data.unread);}catch{}}
 function drawMessage(item,data,isInbox=false){
  const row=el('article',null,'community-message'+(isInbox&&!item.isRead?' unread':''));row.dataset.messageId=item.id;
  const avatar=el('span',(item.username||'?')[0].toUpperCase(),'social-avatar'),wrap=el('div'),meta=el('div',null,'social-meta');
  const author=button(item.username,'community-author');author.onclick=()=>replyTo(item.username);
  const time=el('time',new Date(item.createdAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}));time.dateTime=item.createdAt;
  meta.append(author,el('span',roleName(item.role),'social-role'),time);
  if(isInbox)meta.append(el('span',item.channel==='announcements'?'Announcement':'Mention in #'+item.channel,'inbox-kind'));
  wrap.append(meta,messageText(item.text,user.username));row.append(avatar,wrap);
  if(isInbox){const open=button('Open','social-delete');open.onclick=async()=>{await read(item);if(section.isConnected)pick(item.channel,item.id);};row.append(open);if(!item.isRead){const done=button('Mark read','social-delete');done.onclick=async()=>{await read(item);refresh();};row.append(done);}}
  else {const reply=button('Reply','social-delete');reply.onclick=()=>replyTo(item.username);if(!form.hidden)row.append(reply);
   if(data.canModerate||item.userId===user.id){const remove=button('Delete','social-delete');remove.onclick=async()=>{if(!confirm('Delete this message?'))return;try{await api('/api/chat/delete',{id:item.id});signature='';refresh();refreshInboxCount();}catch(e){notice.textContent=e.message;}};row.append(remove);}
  }
  return row;
 }
 async function refresh(){
  if(!section.isConnected||loading)return;loading=true;const token=generation,room=channel;
  try{
   const data=await api(room==='inbox'?'/api/inbox':'/api/chat?channel='+encodeURIComponent(room));
   if(!section.isConnected||token!==generation)return;
   if(room==='inbox')setUnread(data.unread);else {form.hidden=data.canPost===false;if(data.mutedUntil)notice.textContent='Muted until '+new Date(data.mutedUntil).toLocaleString();else if(notice.textContent.startsWith('Muted until '))notice.textContent='';}
   const items=room==='inbox'?data.items:data.messages,next=JSON.stringify([items,data.canModerate,data.canPost]);if(next===signature&&!focusMessage)return;
   signature=next;const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<100,previousTop=log.scrollTop,anchor=[...log.children].find(n=>n.dataset.messageId&&n.offsetTop+n.offsetHeight>log.scrollTop+log.offsetTop);const offset=anchor?anchor.getBoundingClientRect().top-log.getBoundingClientRect().top:0;log.replaceChildren();
   if(!items.length)log.append(el('p',room==='inbox'?'You’re all caught up.':room==='announcements'?'No announcements yet.':'No messages yet. Start the conversation.','social-empty'));
   for(const item of items)log.append(drawMessage(item,data,room==='inbox'));
   if(focusMessage){const target=[...log.children].find(x=>x.dataset.messageId===focusMessage);if(target){target.classList.add('message-focus');target.scrollIntoView({block:'center'});}else notice.textContent='This message is older than the current channel view.';focusMessage=null;}
   else if(bottom&&room!=='inbox')log.scrollTop=log.scrollHeight;else {const nextAnchor=anchor&&[...log.children].find(n=>n.dataset.messageId===anchor.dataset.messageId);log.scrollTop=previousTop;if(nextAnchor)log.scrollTop+=nextAnchor.getBoundingClientRect().top-log.getBoundingClientRect().top-offset;}jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;
  }catch(e){if(section.isConnected&&token===generation)notice.textContent=e.message;}
  finally{loading=false;if(token!==generation&&section.isConnected)refresh();}
 }
 markAll.onclick=async()=>{markAll.disabled=true;try{await api('/api/inbox/read',{all:true});signature='';await refresh();}catch(e){notice.textContent=e.message;}finally{markAll.disabled=false;}};
 function mentionPrefix(){const end=input.selectionStart;const value=input.value.slice(0,end);const match=/(?:^|[^a-zA-Z0-9_@])@([a-zA-Z0-9_]{1,20})$/.exec(value);return match?{end,word:match[1]}:null;}
 input.addEventListener('input',()=>{drafts.set(key(),input.value);clearTimeout(typingTimer);const seq=++memberRequest;const prefix=mentionPrefix();suggestions.hidden=true;if(!prefix)return;
  typingTimer=setTimeout(async()=>{try{const data=await api('/api/chat/members?q='+encodeURIComponent(prefix.word));if(seq!==memberRequest||!section.isConnected)return;suggestions.replaceChildren();for(const name of data.members){const b=button('@'+name,'community-nav-item');b.onclick=()=>{const start=prefix.end-prefix.word.length-1;input.setRangeText('@'+name+' ',start,prefix.end,'end');suggestions.hidden=true;drafts.set(key(),input.value);input.focus();};suggestions.append(b);}suggestions.hidden=!data.members.length;}catch{}},180);
 });
 input.addEventListener('keydown',e=>{if(e.key==='Escape'){memberRequest++;suggestions.hidden=true;}});
 form.onsubmit=async e=>{e.preventDefault();if(form.hidden||send.disabled)return;const text=input.value.trim(),room=channel,draftKey=key();if(!text)return;send.disabled=true;notice.textContent='Sending…';
  try{await api('/api/chat',{channel:room,text});if((drafts.get(draftKey)||'').trim()===text)drafts.delete(draftKey);if(channel===room){if(input.value.trim()===text)input.value='';signature='';suggestions.hidden=true;notice.textContent='';log.scrollTop=log.scrollHeight;refresh();}}
  catch(e){if(channel===room)notice.textContent=e.message;}finally{send.disabled=false;if(channel===room)input.focus();}
 };
 pick(channelNames.includes(preferences.chatChannel)?preferences.chatChannel:'general');refreshInboxCount();const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);clearTimeout(typingTimer);return;}refresh();if(channel!=='inbox')refreshInboxCount();},5000);
}
