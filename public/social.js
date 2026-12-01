import {localDay,groupMessage} from './community-format.js';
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

const chatIcons={chat:'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.6-4.2A8.5 8.5 0 1 1 21 11.5Z',hash:'M5 9h14M5 15h14M11 3 7 21M17 3l-4 18',inbox:'M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4Zm-2 10h6l2 3h4l2-3h6',announce:'m3 9 15-5v16L3 15V9Zm4 7 2 5h3l-2-6M21 9v6',help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-3-13a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01',send:'m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13',reply:'m9 10-5 5 5 5M4 15h10a6 6 0 0 0 6-6V4',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',check:'m5 12 4 4L19 6',arrow:'M5 12h14m-7-7 7 7-7 7'};
function chatIcon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');path.setAttribute('d',chatIcons[name]||chatIcons.hash);svg.append(path);return svg;
}
function iconButton(label,glyph,cls='community-icon-action'){
 const b=button('',cls);b.append(chatIcon(glyph));b.title=label;b.setAttribute('aria-label',label);return b;
}
const roomInfo={general:{title:'general',icon:'hash',description:'General conversation'},announcements:{title:'announcements',icon:'announce',description:'Updates from the Chroma team'},help:{title:'help',icon:'help',description:'Questions and support'},'off-topic':{title:'off-topic',icon:'hash',description:'Everything else'},inbox:{title:'Inbox',icon:'inbox',description:'Mentions and announcements'}};

const channelNames=['announcements','general','help','off-topic'];
const staffRoles=new Set(['moderator','community_manager','admin']);
function messageText(value,username){
 const p=el('p'),pattern=/(^|[^a-zA-Z0-9_@])(@[a-zA-Z0-9_]{3,20})(?![a-zA-Z0-9_])/g;
 let last=0;for(const match of value.matchAll(pattern)){const start=match.index+match[1].length;p.append(document.createTextNode(value.slice(last,start)));const tag=el('span',match[2],'mention'+(match[2].slice(1).toLowerCase()===username.toLowerCase()?' mention-me':''));p.append(tag);last=start+match[2].length;}p.append(document.createTextNode(value.slice(last)));return p;
}
export function mountChat(stage,api,user,preferences={},account={}){
 const {section,head,body}=shell(stage,'Chat','');
 section.classList.add('community-shell');head.replaceChildren();
 const headerIdentity=el('div',null,'community-brand'),headerLogo=el('span',null,'community-brand-icon');headerLogo.append(chatIcon('chat'));headerIdentity.append(headerLogo,el('h1','Chat'));head.append(headerIdentity);
 const layout=el('div',null,'community-layout'),nav=el('nav',null,'community-nav'),main=el('div',null,'community-main');
 const roomTitle=el('h2','general'),roomDescription=el('p','General conversation'),roomHeader=el('div',null,'community-room-head'),roomIcon=el('span',null,'community-room-icon'),roomCopy=el('div',null,'community-room-copy');
 roomIcon.append(chatIcon('hash'));roomCopy.append(roomTitle,roomDescription);roomHeader.append(roomIcon,roomCopy);
 const log=el('div',null,'social-log'),notice=el('p',null,'social-notice'),suggestions=el('div',null,'mention-suggestions'),{form,input,send}=composer('Message #general',preferences.chatSend);
 input.maxLength=2000;input.rows=1;send.replaceChildren(chatIcon('send'));send.className='community-send';send.setAttribute('aria-label','Send message');send.title='Send message';suggestions.hidden=true;log.setAttribute('aria-label','Messages');log.setAttribute('role','log');log.setAttribute('aria-live','off');
 let sending=false,channel='general',signature='',loading=false,generation=0,memberRequest=0,typingTimer,unread=0,focusMessage=null;
 nav.setAttribute('aria-label','Chat channels');
 const inbox=button('','community-nav-item inbox-nav'),badge=el('span','0','inbox-count');badge.hidden=true;inbox.append(chatIcon('inbox'),el('span','Inbox','community-nav-text'),badge);const inboxSlot=el('div',null,'community-inbox-slot');inboxSlot.append(inbox);head.append(inboxSlot);
 const buttons=new Map([['inbox',inbox]]);
 for(const name of ['general','announcements','help','off-topic']){const b=button('','community-nav-item');b.append(chatIcon(roomInfo[name].icon),el('span',name,'community-nav-text'));buttons.set(name,b);nav.append(b);}

 const markAll=button('Mark all as read','chroma-action secondary');markAll.hidden=true;roomHeader.append(markAll);
 const footer=el('div',null,'community-footer');const jump=button('↓ Latest messages','community-jump');jump.hidden=true;jump.onclick=()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;};footer.append(jump,suggestions,notice,form);log.addEventListener('scroll',()=>{jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;});main.append(roomHeader,log,footer);layout.append(main);head.append(nav);body.append(layout);
 function resizeInput(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,132)+'px';}
 function updateSend(){send.disabled=sending||!input.value.trim()||form.hidden;}
 const key=()=>channel;
 const drafts={get:name=>account.drafts?.[name],set:(name,value)=>account.saveDraft?.(name,value),delete:name=>account.saveDraft?.(name,'')};
 const setUnread=n=>{unread=n;badge.hidden=!n;badge.textContent=n>99?'99+':String(n);};
 function pick(name,messageId=null){
  if(generation>0&&channel!=='inbox')drafts.set(key(),input.value);channel=name;generation++;signature='';focusMessage=messageId;memberRequest++;suggestions.hidden=true;
  for(const [id,b] of buttons){b.classList.toggle('active',id===name);if(id===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  roomIcon.replaceChildren(chatIcon(roomInfo[name].icon));roomTitle.textContent=roomInfo[name].title;roomDescription.textContent=roomInfo[name].description;
  markAll.hidden=name!=='inbox';form.hidden=name==='inbox'||(name==='announcements'&&!staffRoles.has(user.role));input.value=drafts.get(key())||'';input.placeholder='Message #'+name;input.setAttribute('aria-label',input.placeholder);resizeInput();updateSend();
  log.replaceChildren();log.append(el('p','Loading…','social-empty'));notice.textContent='';refresh();
 }
 for(const [name,b] of buttons)b.onclick=()=>pick(name);
 function replyTo(username){if(channel==='inbox'||form.hidden)return;input.value+=(input.value&&!/\s$/.test(input.value)?' ':'')+'@'+username+' ';drafts.set(key(),input.value);resizeInput();updateSend();input.focus();}
 async function read(item){try{await api('/api/inbox/read',{id:item.id});signature='';await refreshInboxCount();}catch(e){notice.textContent=e.message;}}
 async function refreshInboxCount(){try{const data=await api('/api/inbox');if(section.isConnected)setUnread(data.unread);}catch{}}
 function drawMessage(item,data,isInbox=false,grouped=false){
  const own=!isInbox&&item.userId===user.id;const row=el('article',null,'community-message'+(isInbox?' inbox-message':'')+(own?' own':'')+(isInbox&&!item.isRead?' unread':'')+(grouped?' grouped':''));row.dataset.messageId=item.id;
  const avatar=el('span',(item.username||'?')[0].toUpperCase(),'social-avatar'),wrap=el('div'),meta=el('div',null,'social-meta');
  const author=button(item.username,'community-author');author.onclick=()=>replyTo(item.username);
  const time=el('time',new Date(item.createdAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}));time.dateTime=item.createdAt;
  meta.append(author);if(item.role!=='user'){const role=el('span',roleName(item.role),'social-role');role.dataset.role=item.role;meta.append(role);}meta.append(time);
  if(isInbox)meta.append(el('span',item.channel==='announcements'?'Announcement':'Mention in #'+item.channel,'inbox-kind'));
  wrap.className='community-message-body';const bubble=el('div',null,'community-bubble');bubble.append(messageText(item.text,user.username));if(!grouped)wrap.append(meta);else{row.setAttribute('aria-label',item.username+' · '+time.textContent);}
  wrap.append(bubble);row.append(avatar,wrap);const actions=el('div',null,'community-message-actions');
  if(isInbox){const open=iconButton('Open message','arrow');open.onclick=async()=>{await read(item);if(section.isConnected)pick(item.channel,item.id);};actions.append(open);if(!item.isRead){const done=iconButton('Mark read','check');done.onclick=async()=>{await read(item);refresh();};actions.append(done);}}
  else {const reply=iconButton('Mention '+item.username,'reply');reply.onclick=()=>replyTo(item.username);if(!form.hidden)actions.append(reply);
   if(data.canModerate||item.userId===user.id){const remove=iconButton('Delete message','trash','community-icon-action danger');remove.onclick=async()=>{if(!confirm('Delete this message?'))return;try{await api('/api/chat/delete',{id:item.id});signature='';refresh();refreshInboxCount();}catch(e){notice.textContent=e.message;}};actions.append(remove);}
  }
  if(actions.childElementCount)row.append(actions);return row;
 }
 async function refresh(){
  if(!section.isConnected||loading)return;loading=true;const token=generation,room=channel;
  try{
   const data=await api(room==='inbox'?'/api/inbox':'/api/chat?channel='+encodeURIComponent(room));
   if(!section.isConnected||token!==generation)return;
   if(room==='inbox')setUnread(data.unread);else {form.hidden=data.canPost===false;updateSend();if(data.mutedUntil)notice.textContent='Muted until '+new Date(data.mutedUntil).toLocaleString();else if(notice.textContent.startsWith('Muted until '))notice.textContent='';}
   const items=room==='inbox'?data.items:data.messages,next=JSON.stringify([items,data.canModerate,data.canPost]);if(next===signature&&!focusMessage)return;
   const first=!signature;signature=next;const bottom=first||log.scrollHeight-log.scrollTop-log.clientHeight<100,previousTop=log.scrollTop,anchor=[...log.children].find(n=>n.dataset.messageId&&n.getBoundingClientRect().bottom>log.getBoundingClientRect().top);const offset=anchor?anchor.getBoundingClientRect().top-log.getBoundingClientRect().top:0;log.replaceChildren();
   if(!items.length){const empty=el('div',null,'community-empty'),symbol=el('span',null,'community-empty-icon');symbol.append(chatIcon(roomInfo[room].icon));empty.append(symbol,el('h3',room==='inbox'?'All caught up':room==='announcements'?'No announcements yet':'No messages yet'));if(room!=='inbox'&&room!=='announcements')empty.append(el('p','Start the conversation.'));log.append(empty);}
   let previous=null;for(const item of items){if(room!=='inbox'&&localDay(item.createdAt)&&localDay(previous?.createdAt)!==localDay(item.createdAt)){const date=el('div',null,'community-date');date.append(el('span',new Date(item.createdAt).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})));log.append(date);}log.append(drawMessage(item,data,room==='inbox',room!=='inbox'&&groupMessage(previous,item)));previous=item;}
   if(focusMessage){const target=[...log.children].find(x=>x.dataset.messageId===focusMessage);if(target){target.classList.add('message-focus');target.scrollIntoView({block:'center'});}else notice.textContent='This message is older than the current channel view.';focusMessage=null;}
   else if(bottom&&room!=='inbox')log.scrollTop=log.scrollHeight;else {const nextAnchor=anchor&&[...log.children].find(n=>n.dataset.messageId===anchor.dataset.messageId);log.scrollTop=previousTop;if(nextAnchor)log.scrollTop+=nextAnchor.getBoundingClientRect().top-log.getBoundingClientRect().top-offset;}jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;
  }catch(e){if(section.isConnected&&token===generation)notice.textContent=e.message;}
  finally{loading=false;if(token!==generation&&section.isConnected)refresh();}
 }
 markAll.onclick=async()=>{markAll.disabled=true;try{await api('/api/inbox/read',{all:true});signature='';await refresh();}catch(e){notice.textContent=e.message;}finally{markAll.disabled=false;}};
 function mentionPrefix(){const end=input.selectionStart;const value=input.value.slice(0,end);const match=/(?:^|[^a-zA-Z0-9_@])@([a-zA-Z0-9_]{1,20})$/.exec(value);return match?{end,word:match[1]}:null;}
 input.addEventListener('input',()=>{resizeInput();updateSend();drafts.set(key(),input.value);clearTimeout(typingTimer);const seq=++memberRequest;const prefix=mentionPrefix();suggestions.hidden=true;if(!prefix)return;
  typingTimer=setTimeout(async()=>{try{const data=await api('/api/chat/members?q='+encodeURIComponent(prefix.word));if(seq!==memberRequest||!section.isConnected)return;suggestions.replaceChildren();for(const name of data.members){const b=button('@'+name,'community-nav-item');b.onclick=()=>{const start=prefix.end-prefix.word.length-1;input.setRangeText('@'+name+' ',start,prefix.end,'end');suggestions.hidden=true;drafts.set(key(),input.value);resizeInput();updateSend();input.focus();};suggestions.append(b);}suggestions.hidden=!data.members.length;}catch{}},180);
 });
 input.addEventListener('keydown',e=>{if(e.key==='Escape'){memberRequest++;suggestions.hidden=true;}});
 form.onsubmit=async e=>{e.preventDefault();if(form.hidden||sending||send.disabled)return;const text=input.value.trim(),room=channel,draftKey=key();if(!text)return;sending=true;updateSend();notice.textContent='Sending…';
  try{await api('/api/chat',{channel:room,text});if((drafts.get(draftKey)||'').trim()===text)drafts.delete(draftKey);if(channel===room){if(input.value.trim()===text)input.value='';resizeInput();signature='';suggestions.hidden=true;notice.textContent='';log.scrollTop=log.scrollHeight;refresh();}}
  catch(e){if(channel===room)notice.textContent=e.message;}finally{sending=false;updateSend();if(channel===room&&!matchMedia('(pointer:coarse)').matches)input.focus();}
 };
 pick(channelNames.includes(preferences.chatChannel)?preferences.chatChannel:'general');refreshInboxCount();const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);clearTimeout(typingTimer);return;}refresh();if(channel!=='inbox')refreshInboxCount();},5000);
}
