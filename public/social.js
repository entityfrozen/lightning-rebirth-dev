import {mountMembers,openMemberActions,openQuickInvite,memberAvatar} from './member-ui.js';
import {mountConnections} from './connections.js';
import {localDay,groupMessage,messageText} from './community-format.js';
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

const chatIcons={spark:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',code:'m8 6-6 6 6 6m8-12 6 6-6 6',game:'M7 8h10a4 4 0 0 1 4 4l1 4a2 2 0 0 1-3 2l-3-3H8l-3 3a2 2 0 0 1-3-2l1-4a4 4 0 0 1 4-4Zm0 2v4m-2-2h4m7 0h.01m2 2h.01',plus:'M12 5v14M5 12h14',settings:'M4 7h16M4 17h16M8 4v6m8 4v6',chat:'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.6-4.2A8.5 8.5 0 1 1 21 11.5Z',hash:'M5 9h14M5 15h14M11 3 7 21M17 3l-4 18',inbox:'M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4Zm-2 10h6l2 3h4l2-3h6',announce:'m3 9 15-5v16L3 15V9Zm4 7 2 5h3l-2-6M21 9v6',help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-3-13a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01',send:'m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13',reply:'m9 10-5 5 5 5M4 15h10a6 6 0 0 0 6-6V4',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',check:'m5 12 4 4L19 6',arrow:'M5 12h14m-7-7 7 7-7 7'};
function chatIcon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');path.setAttribute('d',chatIcons[name]||chatIcons.hash);svg.append(path);return svg;
}
function iconButton(label,glyph,cls='community-icon-action'){
 const b=button('',cls);b.append(chatIcon(glyph));b.title=label;b.setAttribute('aria-label',label);return b;
}
const roomInfo={general:{title:'general',icon:'hash',description:'General conversation'},announcements:{title:'announcements',icon:'announce',description:'Updates from the Chroma team'},help:{title:'help',icon:'help',description:'Questions and support'},'off-topic':{title:'off-topic',icon:'hash',description:'Everything else'},inbox:{title:'Inbox',icon:'inbox',description:'Mentions and announcements'}};

const channelNames=['general','announcements','help','off-topic'];
const seedRooms=()=>channelNames.map((id,i)=>({id,name:id,description:roomInfo[id].description,icon:roomInfo[id].icon,color:'neutral',staffOnly:id==='announcements',broadcast:id==='announcements',position:(i+1)*10}));
const staffRoles=new Set(['moderator','community_manager','admin']);
export function mountChat(stage,api,user,preferences={},account={}){
 const {section,head,body}=shell(stage,'Chat','');
 section.classList.add('community-shell');head.replaceChildren();
 const headerIdentity=el('div',null,'community-brand'),headerLogo=el('span',null,'community-brand-icon');headerLogo.append(chatIcon('chat'));headerIdentity.append(headerLogo,el('h1','Chat'));head.append(headerIdentity);const connections=button('Messages','chroma-action community-dm-link');connections.onclick=()=>{section.remove();mountConnections(stage,api,user,()=>mountChat(stage,api,user,preferences,account),{onGame:account.onGame});};head.append(connections);
 const layout=el('div',null,'community-layout'),nav=el('nav',null,'community-nav'),main=el('div',null,'community-main');
 const roomTitle=el('h2','general'),roomDescription=el('p','General conversation'),roomHeader=el('div',null,'community-room-head'),roomIcon=el('span',null,'community-room-icon'),roomCopy=el('div',null,'community-room-copy');
 roomIcon.append(chatIcon('hash'));roomCopy.append(roomTitle,roomDescription);roomHeader.append(roomIcon,roomCopy);
 const log=el('div',null,'social-log'),notice=el('p',null,'social-notice'),suggestions=el('div',null,'mention-suggestions'),{form,input,send}=composer('Message #general',preferences.chatSend);
 input.maxLength=2000;input.rows=1;send.replaceChildren(chatIcon('send'));send.className='community-send';send.setAttribute('aria-label','Send message');send.title='Send message';suggestions.hidden=true;log.setAttribute('aria-label','Messages');log.setAttribute('role','log');log.setAttribute('aria-live','off');
 let rooms=seedRooms(),canManage=false,roomSignature='',seenMessages=new Set(),unreadIds=new Set(),readTimer,reading=false,sending=false,channel='general',signature='',loading=false,generation=0,memberRequest=0,typingTimer,unread=0,focusMessage=null,replyTarget=null,editTarget=null,query='',pinnedOnly=false,searchTimer;
 nav.setAttribute('aria-label','Chat channels');
 const inbox=button('','community-nav-item inbox-nav'),badge=el('span','0','inbox-count');badge.hidden=true;inbox.append(chatIcon('inbox'),el('span','Inbox','community-nav-text'),badge);const inboxSlot=el('div',null,'community-inbox-slot');inboxSlot.append(inbox);head.append(inboxSlot);
 const buttons=new Map([['inbox',inbox]]);
 const manage=iconButton('Manage channels','settings','community-channel-manage');manage.hidden=true;inboxSlot.append(manage);
 function roomFor(id){return id==='inbox'?{id,name:'Inbox',...roomInfo.inbox}:rooms.find(r=>r.id===id)||{id,name:id,icon:'hash',description:'',color:'neutral'};}
 function renderRooms(next,allowed){rooms=next;canManage=allowed;manage.hidden=!allowed;const sig=JSON.stringify(next);if(sig===roomSignature)return;roomSignature=sig;nav.replaceChildren();for(const [id] of buttons)if(id!=='inbox')buttons.delete(id);for(const room of rooms){const b=button('','community-nav-item');b.dataset.channelColor=room.color;b.append(chatIcon(room.icon),el('span',room.name,'community-nav-text'));b.onclick=()=>pick(room.id);buttons.set(room.id,b);nav.append(b);}if(!rooms.some(r=>r.id===channel)&&channel!=='inbox'){pick('general');return;}paintRoom();}
 function paintRoom(){const room=roomFor(channel);for(const [id,b] of buttons){b.classList.toggle('active',id===channel);if(id===channel)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}roomIcon.replaceChildren(chatIcon(room.icon));roomTitle.textContent=room.name;roomDescription.textContent=room.description;if(channel!=='inbox'){input.placeholder='Message #'+room.name;input.setAttribute('aria-label',input.placeholder);}section.dataset.channelColor=room.color||'neutral';}
 async function loadRooms(){const data=await api('/api/chat/channels');if(section.isConnected)renderRooms(data.channels,data.canManage);}

 const markAll=button('Mark all as read','chroma-action secondary');markAll.hidden=true;roomHeader.append(markAll);
 const tools=el('div',null,'chat-qol-tools'),search=el('input'),pins=button('Pins','chat-qol-button');search.type='search';search.placeholder='Search messages';search.setAttribute('aria-label','Search this channel');tools.append(search,pins);main.append(tools);
 const context=el('div',null,'chat-qol-context');context.hidden=true;const pollButton=button('+','chat-qol-button');pollButton.title='Create poll';pollButton.setAttribute('aria-label','Create poll');form.prepend(pollButton);
 const footer=el('div',null,'community-footer');const jump=button('↓ Latest messages','community-jump');jump.hidden=true;jump.onclick=()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;};footer.append(jump,suggestions,notice,context,form);log.addEventListener('scroll',()=>{jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;});main.append(roomHeader,tools,log,footer);layout.append(main);head.append(nav);body.append(layout);
 const openDM=thread=>{section.remove();mountConnections(stage,api,user,()=>mountChat(stage,api,user,preferences,account),{thread,onGame:account.onGame});};
 const memberPanel=mountMembers(layout,api,user,{onMessage:openDM,onGame:account.onGame});
 const quickInvite=iconButton('Invite to a game','game','community-icon-action chat-invite');quickInvite.onclick=()=>openQuickInvite(section,api,account.onGame);quickInvite.hidden=!account.onGame;roomHeader.append(quickInvite);
 const memberToggle=button('Members','chat-qol-button chat-member-toggle');memberToggle.setAttribute('aria-expanded','false');memberToggle.onclick=()=>{const visible=layout.classList.toggle('members-open');memberToggle.setAttribute('aria-expanded',String(visible));};roomHeader.append(memberToggle);
 let memberHeartbeat=Date.now();api('/api/connections/presence',{}).catch(()=>{});
 function resizeInput(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,132)+'px';}
 function updateSend(){send.disabled=sending||!input.value.trim()||form.hidden;}
 const key=()=>channel;
 const drafts={get:name=>account.drafts?.[name],set:(name,value)=>account.saveDraft?.(name,value),delete:name=>account.saveDraft?.(name,'')};
 const setUnread=n=>{unread=n;badge.hidden=!n;badge.textContent=n>99?'99+':String(n);account.onUnread?.(n);};
 function paintContext(){context.replaceChildren();const target=editTarget||replyTarget;context.hidden=!target;if(!target)return;context.append(el('span',editTarget?'Editing message':'Replying to '+target.username+' · '+target.text.slice(0,90)));const cancel=button('×','chat-qol-button');cancel.setAttribute('aria-label','Cancel');cancel.onclick=()=>{if(editTarget)input.value=drafts.get(key())||'';editTarget=replyTarget=null;paintContext();resizeInput();updateSend();};context.append(cancel);}
 function pick(name,messageId=null){
  if(name!=='inbox'&&!rooms.some(r=>r.id===name))return;
  if(generation>0&&channel!=='inbox'&&!editTarget)drafts.set(key(),input.value);replyTarget=editTarget=null;paintContext();query='';pinnedOnly=false;search.value='';pins.setAttribute('aria-pressed','false');tools.hidden=name==='inbox';channel=name;generation++;signature='';seenMessages=new Set();unreadIds.clear();focusMessage=messageId;memberRequest++;suggestions.hidden=true;
  paintRoom();const room=roomFor(name);main.classList.remove('community-room-enter');void main.offsetWidth;main.classList.add('community-room-enter');
  markAll.hidden=name!=='inbox';form.hidden=name==='inbox'||(room.staffOnly&&!staffRoles.has(user.role));input.value=drafts.get(key())||'';input.placeholder='Message #'+room.name;input.setAttribute('aria-label',input.placeholder);resizeInput();updateSend();
  log.replaceChildren();log.append(el('p','Loading…','social-empty'));notice.textContent='';refresh();
 }
 for(const [name,b] of buttons)b.onclick=()=>pick(name);
 function replyTo(username){if(channel==='inbox'||form.hidden)return;input.value+=(input.value&&!/\s$/.test(input.value)?' ':'')+'@'+username+' ';drafts.set(key(),input.value);resizeInput();updateSend();input.focus();}
 async function read(item){try{await api('/api/inbox/read',{id:item.id});signature='';await refreshInboxCount();}catch(e){notice.textContent=e.message;}}
 async function refreshInboxCount(){try{const data=await api('/api/inbox');if(section.isConnected)setUnread(data.unread);}catch{}}
 async function act(item,action,extra={},control){
  if(control)control.disabled=true;
  try{await api('/api/chat/action',{id:item.id,action,...extra});signature='';await refresh();}
  catch(e){notice.textContent=e.message;}finally{if(control)control.disabled=false;}
 }
 const emojiChoices=['👍','❤️','😂','🔥','🎉','👀','💀','🤔'];
 function drawPoll(item,bubble,data){
  const poll=item.poll,card=el('div',null,'chat-poll');
  card.append(el('small',poll.closed?'Poll ended':'Poll · Ends '+new Date(poll.endsAt).toLocaleString()));
  poll.options.forEach((option,index)=>{
   const pct=poll.total?Math.round(option.count/poll.total*100):0;
   const b=button('','chat-poll-option');b.setAttribute('aria-pressed',String(poll.mine===index));b.style.setProperty('--vote',pct+'%');
   b.append(el('span',option.text),el('small',option.count+' · '+pct+'%'));b.disabled=poll.closed||!!data.mutedUntil;
   b.onclick=()=>act(item,'vote',{choice:poll.mine===index?null:index},b);card.append(b);
  });
  const foot=el('div',null,'chat-poll-footer');foot.append(el('small',poll.total+' vote'+(poll.total===1?'':'s')+' · Single choice'));
  if(!poll.closed&&(item.userId===user.id||data.canModerate)){const close=button('End poll','chat-qol-button');close.onclick=()=>{if(confirm('End this poll?'))act(item,'closePoll',{},close);};foot.append(close);}
  card.append(foot);bubble.append(card);
 }
 function drawMessage(item,data,isInbox=false,grouped=false){
  const own=!isInbox&&item.userId===user.id;const row=el('article',null,'community-message'+(isInbox?' inbox-message':'')+(own?' own':'')+(isInbox&&!item.isRead?' unread':'')+(grouped?' grouped':''));row.dataset.messageId=item.id;const renderedText=messageText(item.text,user.username);if(renderedText.querySelector('.mention-me')&&!own)row.classList.add('mentioned-me');
  const showMember=()=>openMemberActions(section,api,user,item.username,{onMessage:openDM,onGame:account.onGame,onChange:memberPanel.refreshFriends});
  const avatar=button((item.username||'?')[0].toUpperCase(),'social-avatar pf-chat-avatar'),wrap=el('div'),meta=el('div',null,'social-meta');avatar.setAttribute('aria-label','Actions for '+item.username);avatar.onclick=showMember;avatar.dataset.memberName=item.username;avatar.replaceChildren(memberAvatar(item.username,memberPanel.isOnline(item.username)));
  const author=button(item.username,'community-author');author.onclick=showMember;
  const time=el('time',new Date(item.createdAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}));time.dateTime=item.createdAt;
  meta.append(author);if(item.role!=='user'){const role=el('span',roleName(item.role),'social-role');role.dataset.role=item.role;meta.append(role);}meta.append(time);
  if(isInbox)meta.append(el('span',item.broadcast?'Announcement':'Mention in #'+(item.channelName||roomFor(item.channel).name),'inbox-kind'));
  wrap.className='community-message-body';const bubble=el('div',null,'community-bubble');if(item.reply&&!isInbox){const quote=button(item.reply.username+(item.reply.text?' · '+item.reply.text:''),'chat-reply-quote');quote.onclick=()=>{const target=[...log.children].find(n=>n.dataset.messageId===item.reply.id);if(target){target.classList.add('message-focus');target.scrollIntoView({block:'center'});}else notice.textContent='The original message is not in this view.';};bubble.append(quote);}bubble.append(renderedText);if(item.editedAt)bubble.append(el('small','(edited)','chat-edited'));if(item.pinnedAt)bubble.append(el('small','Pinned','chat-edited'));if(item.poll&&!isInbox)drawPoll(item,bubble,data);if(!grouped)wrap.append(meta);else{row.setAttribute('aria-label',item.username+' · '+time.textContent);}
  wrap.append(bubble);row.append(avatar,wrap);const actions=el('div',null,'community-message-actions');
  if(isInbox){const open=iconButton('Open message','arrow');open.onclick=async()=>{await read(item);if(section.isConnected){try{await loadRooms();}catch{}if(rooms.some(r=>r.id===item.channel))pick(item.channel,item.id);else notice.textContent='This channel is no longer available.';}};actions.append(open);if(!item.isRead){const done=iconButton('Mark read','check');done.onclick=async()=>{await read(item);refresh();};actions.append(done);}}
  else {
   const reply=iconButton('Reply to '+item.username,'reply');reply.onclick=()=>{if(editTarget)input.value=drafts.get(key())||'';editTarget=null;replyTarget=item;paintContext();resizeInput();updateSend();input.focus();};if(!form.hidden)actions.append(reply);
   const more=el('details',null,'chat-message-more'),summary=el('summary','···');summary.setAttribute('aria-label','Message actions');more.append(summary);const menu=el('div',null,'chat-message-menu');
   const copy=button('Copy text','chat-qol-button');copy.onclick=()=>{navigator.clipboard.writeText(item.text).catch(e=>{notice.textContent=e.message;});more.open=false;};menu.append(copy);
   if(own&&!item.poll&&!form.hidden){const edit=button('Edit','chat-qol-button');edit.onclick=()=>{if(!editTarget)drafts.set(key(),input.value);replyTarget=null;editTarget=item;input.value=item.text;paintContext();resizeInput();updateSend();input.focus();more.open=false;};menu.append(edit);}
   if(data.canModerate){const pin=button(item.pinnedAt?'Unpin':'Pin','chat-qol-button');pin.onclick=()=>{more.open=false;act(item,'pin',{active:!item.pinnedAt},pin);};menu.append(pin);}
   const reactionBar=el('div',null,'chat-reactions');
   for(const reaction of item.reactions||[]){const b=button(reaction.emoji+' '+reaction.count,'chat-reaction');b.setAttribute('aria-pressed',String(reaction.mine));b.disabled=!!data.mutedUntil;b.onclick=()=>act(item,'react',{emoji:reaction.emoji,active:!reaction.mine},b);reactionBar.append(b);}
   if(reactionBar.childElementCount)wrap.append(reactionBar);
   if(!data.mutedUntil){const picker=el('div',null,'chat-emoji-picker');for(const emoji of emojiChoices){const b=button(emoji,'chat-qol-button');b.title='React '+emoji;b.onclick=()=>{more.open=false;act(item,'react',{emoji,active:!item.reactions?.some(r=>r.emoji===emoji&&r.mine)},b);};picker.append(b);}menu.append(picker);}
   more.append(menu);actions.append(more);
   if(data.canModerate||item.userId===user.id){const remove=iconButton('Delete message','trash','community-icon-action danger');remove.onclick=async()=>{if(!confirm('Delete this message?'))return;try{await api('/api/chat/delete',{id:item.id});signature='';refresh();refreshInboxCount();}catch(e){notice.textContent=e.message;}};actions.append(remove);}
  }
  if(actions.childElementCount)row.append(actions);return row;
 }
 async function refresh(){
  if(!section.isConnected||loading)return;loading=true;const token=generation,room=channel;
  try{
   const data=await api(room==='inbox'?'/api/inbox':'/api/chat?channel='+encodeURIComponent(room)+(query?'&q='+encodeURIComponent(query):'')+(pinnedOnly?'&pins=1':''));
   if(!section.isConnected||token!==generation)return;
   if(room==='inbox')setUnread(data.unread);else {renderRooms(data.channels,data.canManage);if(token!==generation)return;form.hidden=data.canPost===false;context.hidden=form.hidden||!(editTarget||replyTarget);updateSend();if(data.mutedUntil)notice.textContent='Muted until '+new Date(data.mutedUntil).toLocaleString();else if(notice.textContent.startsWith('Muted until '))notice.textContent='';}
   const items=room==='inbox'?data.items:data.messages;unreadIds=new Set(room==='inbox'?[]:items.filter(x=>x.notificationUnread).map(x=>x.id));const next=JSON.stringify([items,data.canModerate,data.canPost,query,pinnedOnly]);if(next===signature&&!focusMessage){scheduleRead();return;}
   const first=!signature;signature=next;const bottom=first||log.scrollHeight-log.scrollTop-log.clientHeight<100,previousTop=log.scrollTop,anchor=[...log.children].find(n=>n.dataset.messageId&&n.getBoundingClientRect().bottom>log.getBoundingClientRect().top);const offset=anchor?anchor.getBoundingClientRect().top-log.getBoundingClientRect().top:0;log.replaceChildren();
   if(!items.length){const empty=el('div',null,'community-empty'),symbol=el('span',null,'community-empty-icon');symbol.append(chatIcon(roomFor(room).icon));empty.append(symbol,el('h3',room==='inbox'?'All caught up':room==='announcements'?'No announcements yet':'No messages yet'));if(room!=='inbox'&&room!=='announcements')empty.append(el('p','Start the conversation.'));log.append(empty);}
   let previous=null;for(const item of items){if(room!=='inbox'&&localDay(item.createdAt)&&localDay(previous?.createdAt)!==localDay(item.createdAt)){const date=el('div',null,'community-date');date.append(el('span',new Date(item.createdAt).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})));log.append(date);}const row=drawMessage(item,data,room==='inbox',room!=='inbox'&&groupMessage(previous,item));if(!seenMessages.has(item.id)){row.classList.add('community-arrival');row.style.setProperty('--enter-delay',Math.min(6,items.indexOf(item))*32+'ms');}log.append(row);previous=item;}
   seenMessages=new Set(items.map(x=>x.id));
   if(focusMessage){const target=[...log.children].find(x=>x.dataset.messageId===focusMessage);if(target){target.classList.add('message-focus');target.scrollIntoView({block:'center'});}else notice.textContent='This message is older than the current channel view.';focusMessage=null;}
   else if(bottom&&room!=='inbox')log.scrollTop=log.scrollHeight;else {const nextAnchor=anchor&&[...log.children].find(n=>n.dataset.messageId===anchor.dataset.messageId);log.scrollTop=previousTop;if(nextAnchor)log.scrollTop+=nextAnchor.getBoundingClientRect().top-log.getBoundingClientRect().top-offset;}jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;scheduleRead();
  }catch(e){if(section.isConnected&&token===generation){notice.textContent=e.message;try{await loadRooms();}catch{}}}
  finally{loading=false;if(token!==generation&&section.isConnected)refresh();}
 }

 function scheduleRead(){clearTimeout(readTimer);readTimer=setTimeout(readVisible,380);}
 async function readVisible(){
  if(reading||channel==='inbox'||section.querySelector('.community-manager[open]')||!section.isConnected||document.hidden||!document.hasFocus()||document.getElementById('root')?.inert)return;
  const rect=log.getBoundingClientRect();const ids=[...log.children].filter(row=>unreadIds.has(row.dataset.messageId)).filter(row=>{const r=row.getBoundingClientRect();return r.bottom>rect.top+4&&r.top<rect.bottom-4;}).map(row=>row.dataset.messageId).slice(0,80);
  if(!ids.length)return;reading=true;
  try{await api('/api/inbox/read',{ids});for(const id of ids)unreadIds.delete(id);await refreshInboxCount();}catch{}finally{reading=false;}
 }
 log.addEventListener('scroll',scheduleRead,{passive:true});

 markAll.onclick=async()=>{markAll.disabled=true;try{await api('/api/inbox/read',{all:true});signature='';await refresh();}catch(e){notice.textContent=e.message;}finally{markAll.disabled=false;}};
 function mentionPrefix(){const end=input.selectionStart;const value=input.value.slice(0,end);const match=/(?:^|[^a-zA-Z0-9_@])@([a-zA-Z0-9_]{1,20})$/.exec(value);return match?{end,word:match[1]}:null;}
 input.addEventListener('input',()=>{resizeInput();updateSend();if(!editTarget)drafts.set(key(),input.value);clearTimeout(typingTimer);const seq=++memberRequest;const prefix=mentionPrefix();suggestions.hidden=true;if(!prefix)return;
  typingTimer=setTimeout(async()=>{try{const data=await api('/api/chat/members?q='+encodeURIComponent(prefix.word));if(seq!==memberRequest||!section.isConnected)return;suggestions.replaceChildren();for(const name of data.members){const b=button('@'+name,'community-nav-item');b.onclick=()=>{const start=prefix.end-prefix.word.length-1;input.setRangeText('@'+name+' ',start,prefix.end,'end');suggestions.hidden=true;drafts.set(key(),input.value);resizeInput();updateSend();input.focus();};suggestions.append(b);}suggestions.hidden=!data.members.length;}catch{}},180);
 });
 input.addEventListener('keydown',e=>{if(e.key==='Escape'){memberRequest++;suggestions.hidden=true;}});
 form.onsubmit=async e=>{e.preventDefault();if(form.hidden||sending||send.disabled)return;const text=input.value.trim(),room=channel,draftKey=key(),editing=editTarget,replying=replyTarget;if(!text)return;sending=true;updateSend();notice.textContent='Sending…';
  try{if(editing)await api('/api/chat/action',{action:'edit',id:editing.id,text});else await api('/api/chat',{channel:room,text,...(replying?{replyTo:replying.id}:{})});if(!editing&&(drafts.get(draftKey)||'').trim()===text)drafts.delete(draftKey);if(channel===room){editTarget=replyTarget=null;paintContext();if(editing)input.value=drafts.get(draftKey)||'';else if(input.value.trim()===text)input.value='';resizeInput();signature='';suggestions.hidden=true;notice.textContent='';log.scrollTop=log.scrollHeight;refresh();}}
  catch(e){if(channel===room)notice.textContent=e.message;}finally{sending=false;updateSend();if(channel===room&&!matchMedia('(pointer:coarse)').matches)input.focus();}
 };

 search.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{query=search.value.trim();generation++;signature='';refresh();},250);});
 pins.onclick=()=>{pinnedOnly=!pinnedOnly;pins.setAttribute('aria-pressed',String(pinnedOnly));generation++;signature='';refresh();};
 pollButton.onclick=()=>{
  if(form.hidden||section.querySelector('.chat-poll-dialog'))return;
  const room=channel,dialog=el('dialog',null,'chat-poll-dialog'),formPoll=el('form'),title=el('h2','Create poll'),question=el('input'),options=el('div',null,'chat-poll-fields'),duration=el('select'),feedback=el('p'),controls=el('div',null,'chat-poll-footer');
  question.placeholder='Ask a question';question.maxLength=300;question.required=true;question.setAttribute('aria-label','Poll question');
  const add=button('Add option','chat-qol-button'),close=button('Cancel','chat-qol-button'),submit=el('button','Post poll','chroma-action');submit.type='submit';
  function addOption(){if(options.children.length>=10)return;const row=el('div',null,'chat-poll-field'),input=el('input'),remove=button('×','chat-qol-button');input.placeholder='Option '+(options.children.length+1);input.maxLength=80;input.required=true;remove.setAttribute('aria-label','Remove option');remove.onclick=()=>{if(options.children.length>2)row.remove();};row.append(input,remove);options.append(row);}
  addOption();addOption();add.onclick=addOption;
  for(const [hours,label] of [[1,'1 hour'],[4,'4 hours'],[24,'24 hours'],[72,'3 days'],[168,'1 week']]){const o=el('option',label);o.value=hours;duration.append(o);}duration.value='24';duration.setAttribute('aria-label','Poll duration');
  controls.append(close,submit);formPoll.append(title,question,options,add,duration,feedback,controls);dialog.append(formPoll);section.append(dialog);close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());dialog.show();question.focus();
  formPoll.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await api('/api/chat',{channel:room,text:question.value,poll:{options:[...options.querySelectorAll('input')].map(i=>i.value),hours:Number(duration.value)}});dialog.close();if(channel===room){query='';search.value='';pinnedOnly=false;pins.setAttribute('aria-pressed','false');signature='';refresh();}}catch(e){feedback.textContent=e.message;submit.disabled=false;}};
 };
 // Use a non-modal dialog so the global privacy cover can always obscure it.
 manage.onclick=async()=>{
  if(!canManage)return;const existing=section.querySelector('.community-manager');if(existing){existing.querySelector('button')?.focus();return;}
  const dialog=el('dialog',null,'community-manager');const header=el('div',null,'community-manager-head'),title=el('h2','Channels'),close=button('Close','community-manager-close');header.append(title,close);const content=el('div',null,'community-manager-content'),list=el('div',null,'community-manager-list'),editor=el('form',null,'community-manager-editor'),feedback=el('p',null,'community-manager-feedback');feedback.setAttribute('role','status');content.append(list,editor);dialog.append(header,content,feedback);section.append(dialog);dialog.addEventListener('close',()=>dialog.remove());close.onclick=()=>dialog.close();
  let all=[],selected=null,busy=false,loaded=false,dragging=null;
  const field=(name,node)=>{const l=el('label',null,'community-manager-field');l.append(el('span',name),node);editor.append(l);return node;};
  const choice=(values)=>{const s=el('select');for(const [id,label] of values){const o=el('option',label);o.value=id;s.append(o);}return s;};
  const name=field('Name',el('input'));name.required=true;name.maxLength=30;name.pattern='[a-z0-9][a-z0-9-]{0,29}';name.placeholder='new-channel';
  const description=field('Description',el('input'));description.maxLength=160;
  const icon=field('Icon',choice([['hash','Hash'],['chat','Chat'],['announce','Announcement'],['help','Help'],['spark','Spark'],['code','Code'],['game','Game']]));
  const color=field('Accent',choice([['neutral','Neutral'],['violet','Violet'],['ocean','Ocean'],['mint','Mint'],['rose','Rose'],['amber','Amber']]));
  const staff=field('Staff-only posting',el('input'));staff.type='checkbox';
  const broadcast=field('Notify everyone of new posts',el('input'));broadcast.type='checkbox';
  const actions=el('div',null,'community-manager-actions'),save=el('button','Create channel','chroma-action'),archive=button('Delete channel','chroma-action secondary');save.type='submit';actions.append(save,archive);editor.append(actions);
  function choose(room){selected=room||null;name.value=room?.name||'';description.value=room?.description||'';icon.value=room?.icon||'hash';color.value=room?.color||'neutral';staff.checked=!!room?.staffOnly;broadcast.checked=!!room?.broadcast;staff.disabled=broadcast.disabled=room?.id==='general'||room?.id==='announcements';save.textContent=room?'Save changes':'Create channel';archive.hidden=!room||['general','announcements'].includes(room.id);archive.textContent=room?.archived?'Restore channel':'Delete channel';drawList();}
  function drawList(){
   list.replaceChildren();const add=button('+ New channel','community-manager-row');add.classList.toggle('active',!selected);add.disabled=busy||!loaded;add.onclick=()=>choose(null);list.append(add);
   const active=all.filter(r=>!r.archived);
   if(active.length)list.append(el('p','Drag to reorder, or use the arrows.','community-order-hint'));
   for(const room of all){
    const row=el('div',null,'community-order-row'),b=button('','community-manager-row');row.dataset.roomId=room.id;b.classList.toggle('active',selected?.id===room.id);b.disabled=busy;b.append(chatIcon(room.icon),el('span',room.name+(room.archived?' · deleted':'')));b.onclick=()=>choose(room);
    if(!room.archived){
     const grip=el('span','⠿','community-order-grip');grip.title='Drag to reorder '+room.name;grip.setAttribute('aria-hidden','true');grip.draggable=!busy;
     grip.ondragstart=e=>{if(busy)return e.preventDefault();dragging=room.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',room.id);row.classList.add('dragging');};
     grip.ondragend=()=>{dragging=null;for(const node of list.children)node.classList.remove('dragging','drop-before','drop-after');};
     row.ondragover=e=>{if(!dragging||dragging===room.id||busy)return;e.preventDefault();e.dataTransfer.dropEffect='move';const rect=row.getBoundingClientRect(),after=e.clientY>rect.top+rect.height/2;row.classList.toggle('drop-before',!after);row.classList.toggle('drop-after',after);};
     row.ondragleave=e=>{if(!row.contains(e.relatedTarget)){row.classList.remove('drop-before','drop-after');}};
     row.ondrop=e=>{if(!dragging||busy)return;e.preventDefault();const from=dragging;dragging=null;const rect=row.getBoundingClientRect(),after=e.clientY>rect.top+rect.height/2;for(const node of list.children)node.classList.remove('dragging','drop-before','drop-after');if(from===room.id)return;const ids=active.map(r=>r.id).filter(id=>id!==from),at=ids.indexOf(room.id);if(at<0)return;ids.splice(at+(after?1:0),0,from);reorder(ids,from);};
     const at=active.findIndex(r=>r.id===room.id);
     const controls=el('div',null,'community-order-buttons');
     for(const [offset,label,symbol] of [[-1,'Move up','↑'],[1,'Move down','↓']]){
      const move=button(symbol,'community-order-step');move.setAttribute('aria-label',label+' '+room.name);move.title=label;move.disabled=busy||at+offset<0||at+offset>=active.length;move.onclick=()=>{const ids=active.map(r=>r.id);[ids[at],ids[at+offset]]=[ids[at+offset],ids[at]];reorder(ids,room.id,offset);};controls.append(move);
     }
     row.append(grip,b,controls);
    }else row.append(b);
    list.append(row);
   }
  }
  async function reorder(ids,focusId,offset){
   if(busy||!loaded||ids.join(',')===all.filter(r=>!r.archived).map(r=>r.id).join(','))return;
   busy=true;save.disabled=archive.disabled=true;feedback.textContent='Saving channel order…';drawList();
   try{const result=await api('/api/chat/channels',{action:'reorder',ids});all=result.channels;renderRooms(all.filter(r=>!r.archived),true);if(selected)selected=all.find(r=>r.id===selected.id)||null;feedback.textContent='Channel order saved.';}
   catch(e){feedback.textContent=e.message;try{const data=await api('/api/chat/channels?all=1');all=data.channels;renderRooms(all.filter(r=>!r.archived),true);if(selected)selected=all.find(r=>r.id===selected.id)||null;}catch{}}
   finally{busy=false;save.disabled=archive.disabled=false;drawList();if(offset){const row=[...list.children].find(n=>n.dataset.roomId===focusId);const step=row?.querySelectorAll('.community-order-step')[offset<0?0:1];if(step&&!step.disabled)step.focus();else row?.querySelector('.community-manager-row')?.focus();}}
  }
  async function mutate(payload){if(busy||!loaded)return;busy=true;save.disabled=archive.disabled=true;drawList();feedback.textContent='Saving…';try{const result=await api('/api/chat/channels',payload);all=result.channels;renderRooms(all.filter(r=>!r.archived),true);const next=payload.id?all.find(r=>r.id===payload.id):all.find(r=>r.name===payload.name);choose(next);feedback.textContent='Saved';refresh();}catch(e){feedback.textContent=e.message;}finally{busy=false;save.disabled=archive.disabled=false;drawList();}}
  editor.onsubmit=e=>{e.preventDefault();mutate({action:selected?'update':'create',id:selected?.id,name:name.value,description:description.value,icon:icon.value,color:color.value,staffOnly:staff.checked,broadcast:broadcast.checked});};
  archive.onclick=()=>{if(!selected)return;if(selected.archived||confirm('Delete #'+selected.name+' from the channel list? Its messages are retained and it can be restored.'))mutate({action:selected.archived?'restore':'archive',id:selected.id});};
  choose(null);dialog.show();dialog.addEventListener('keydown',e=>{if(e.key==='Escape')dialog.close();});close.focus();save.disabled=true;try{const data=await api('/api/chat/channels?all=1');if(dialog.isConnected){all=data.channels;loaded=true;drawList();save.disabled=false;}}catch(e){feedback.textContent=e.message;}
 };

 renderRooms(rooms,false);pick(account.initial==='inbox'?'inbox':channelNames.includes(preferences.chatChannel)?preferences.chatChannel:'general');loadRooms().catch(e=>{if(section.isConnected)notice.textContent=e.message;});refreshInboxCount();
 const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);clearTimeout(typingTimer);clearTimeout(readTimer);return;}if(!document.hidden&&Date.now()-memberHeartbeat>30000){memberHeartbeat=Date.now();api('/api/connections/presence',{}).catch(()=>{});memberPanel.refreshFriends().then(()=>{if(!section.isConnected)return;for(const avatar of log.querySelectorAll('[data-member-name]')){const name=avatar.dataset.memberName;avatar.replaceChildren(memberAvatar(name,memberPanel.isOnline(name)));}});}refresh();if(channel!=='inbox')refreshInboxCount();else loadRooms().catch(()=>{});scheduleRead();},5000);

}
