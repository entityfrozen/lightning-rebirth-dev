import {localDay,messageText} from './community-format.js';
import {openMemberActions,parseGameInvite,inviteCard} from './member-ui.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn)=>{const b=el('button',text,'c12-button');b.type='button';b.onclick=fn;return b;};
const dmDrafts=new Map();
const emojis=['👍','❤️','😂','🎉','👀'];
function avatar(name,cls='dm-avatar'){const n=el('span',name.slice(0,2).toUpperCase(),cls);let h=0;for(const c of name)h=(h*31+c.charCodeAt(0))>>>0;n.dataset.tone=String(h%5);return n;}
function threadName(t,user){return t.title||t.members.filter(n=>n!==user.username).join(', ')||'Conversation';}
function iconButton(label,symbol,fn,cls='dm-icon'){const b=button(symbol,fn);b.className=cls;b.title=label;b.setAttribute('aria-label',label);return b;}
const field=(name,value='',type='text')=>{const n=el('input');n.type=type;n.value=value;n.placeholder=name;n.setAttribute('aria-label',name);return n;};
export function mountConnections(stage,api,user,back,initial={}){
 const root=el('section',null,'c12-shell'),nav=el('nav',null,'c12-nav'),content=el('div',null,'c12-content'),notice=el('p','','c12-notice');
 root.classList.add('connections-plus');root.append(nav,notice,content);stage.append(root);
 let tab='messages',active=initial.thread||null,openMobile=!!initial.thread,epoch=0,loading=false,disposed=false,typingAt=0,threadRefresh=null,heartbeat=0;
 const request=(path,data)=>api('/api/connections/'+path,data);
 const openMember=(name,onChange)=>openMemberActions(root,api,user,name,{onChange,onGame:initial.onGame,onMessage:thread=>{active=thread;openMobile=true;switchTo('messages');}});
 const live=token=>!disposed&&root.isConnected&&epoch===token;
 const action=async(fn)=>{notice.textContent='';try{await fn();}catch(e){if(root.isConnected)notice.textContent=e.message;}};
 function switchTo(next){tab=next;epoch++;threadRefresh=null;content.replaceChildren();notice.textContent='';for(const b of nav.children)b.classList.toggle('active',b.dataset.tab===tab);const token=epoch;action(()=>next==='messages'?messages(token):next==='people'?people(token):reports(token));}
 nav.append(button('← Community',()=>{disposed=true;clearInterval(timer);root.remove();back();}));
 for(const [key,name] of [['messages','Messages'],['people','Friends'],...(['admin','moderator','community_manager'].includes(user.role)?[['reports','Reports']]:[])]){const b=button(name,()=>switchTo(key));b.dataset.tab=key;nav.append(b);}
 async function people(token){
  const search=field('Find a username'),find=button('Search',()=>action(load)),list=el('div',null,'c12-list');
  content.append(el('h2','People'),search,find,list);
  async function change(path,username,kind){await request(path,{username,action:kind});await load();}
  async function load(){const data=await request('people?q='+encodeURIComponent(search.value.trim()));if(!live(token))return;list.replaceChildren();
   const row=(name,status)=>{const n=el('div',null,'c12-person');n.append(button(name,()=>openMember(name,load)),el('small',status));list.append(n);return n;};
   list.append(el('h3','Search results'));for(const p of data.matches){const n=row(p.username,'Member');n.append(button('Request',()=>action(()=>change('friend',p.username,'request'))),button('Block',()=>action(()=>change('block',p.username,'add'))));}
   list.append(el('h3','Friends & requests'));for(const p of data.friends){const n=row(p.username,p.accepted?(p.online?'Online':'Friend'):p.outgoing?'Request sent':'Incoming request');if(p.accepted)n.append(button('Message',()=>action(async()=>{const t=await request('threads',{members:[p.username]});active=t.thread;switchTo('messages');})));else if(!p.outgoing)n.append(button('Accept',()=>action(()=>change('friend',p.username,'accept'))));n.append(button(p.accepted?'Remove':'Cancel / decline',()=>action(()=>change('friend',p.username,'remove'))),button('Block',()=>action(()=>change('block',p.username,'add'))));}
   list.append(el('h3','Blocked'));for(const p of data.blocks)row(p.username,'Blocked').append(button('Unblock',()=>action(()=>change('block',p.username,'remove'))));
  }
  search.onkeydown=e=>{if(e.key==='Enter')action(load);};await load();
 }
 async function messages(token){
  const layout=el('div',null,'c12-messenger dm-layout'),side=el('aside',null,'c12-threads dm-sidebar'),panel=el('div',null,'c12-conversation dm-panel'),list=el('div',null,'dm-thread-list');
  const heading=el('header',null,'dm-header'),log=el('div',null,'c12-log dm-log'),typing=el('p','','dm-typing'),composer=el('form',null,'c12-compose dm-composer'),text=el('textarea'),send=el('button','➤','dm-send'),replyBar=el('div',null,'dm-reply'),footer=el('div',null,'dm-footer'),empty=el('div',null,'dm-empty');
  const threadSearch=field('Search conversations','','search'),newConversation=iconButton('New conversation','+',chooseConversation),sideHead=el('div',null,'dm-side-head'),jump=iconButton('Jump to latest','↓ Latest',()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;},'dm-jump');
  let replyTo=null,editing=null,editDraft='',sending=false,signature='',threadSig='',currentThreads=[],currentPage=[],headerId=null,threadId=null,requestSeq=0,lastApplied=0,findQuery='',searching=false;
  const draftKey=()=>user.id+':'+active;
  text.maxLength=2000;text.placeholder='Message';text.rows=1;text.setAttribute('aria-label','Message');send.type='submit';send.title='Send message';send.setAttribute('aria-label','Send message');
  const emojiPicker=el('details',null,'dm-emoji-picker'),emojiSummary=el('summary','☺'),emojiList=el('div',null,'dm-emoji-list');emojiSummary.title='Insert emoji';emojiSummary.setAttribute('aria-label','Insert emoji');
  for(const emoji of ['😀','😂','❤️','👍','🔥','🎉','💀','😭','👀','🙌','✨','😎'])emojiList.append(button(emoji,()=>{if(text.value.length+emoji.length<=2000){text.setRangeText(emoji,text.selectionStart,text.selectionEnd,'end');text.dispatchEvent(new Event('input'));text.focus();}emojiPicker.open=false;}));
  emojiPicker.append(emojiSummary,emojiList);composer.append(text,emojiPicker,send);replyBar.hidden=true;jump.hidden=true;
  sideHead.append(el('h2','Direct messages'),newConversation);side.append(sideHead,threadSearch,list);
  empty.append(el('span','✦','dm-empty-mark'),el('h2','Your messages'),el('p','Choose a conversation or start a new one.'),button('New conversation',chooseConversation));
  log.setAttribute('role','log');log.setAttribute('aria-live','off');log.setAttribute('aria-label','Direct messages');
  footer.append(jump,typing,replyBar,composer);panel.append(heading,empty,log,footer);layout.append(side,panel);content.append(layout);
  function resize(){text.style.height='auto';text.style.height=Math.min(text.scrollHeight,124)+'px';send.disabled=sending||!text.value.trim();}
  function resetReply(restore=false){if(restore&&editing)text.value=editDraft;replyTo=null;editing=null;replyBar.replaceChildren();replyBar.hidden=true;send.title='Send message';resize();}
  function updateReply(m,edit){
   if(edit){if(!editing)editDraft=text.value;editing=m.id;replyTo=null;text.value=m.text;}
   else{if(editing)text.value=editDraft;editing=null;replyTo=m.id;}
   replyBar.replaceChildren(el('span',(edit?'Editing message':'Replying to '+m.username+' · '+m.text.slice(0,95))),iconButton('Cancel','×',()=>resetReply(true)));replyBar.hidden=false;send.title=edit?'Save edit':'Send message';resize();text.focus();
  }
  function chooseConversation(){
   if(!live(token)||root.querySelector('.dm-new-dialog'))return;
   const d=el('dialog',null,'member-dialog dm-new-dialog'),head=el('header',null,'member-dialog-head'),body=el('div',null,'member-dialog-body'),search=field('Find friends','','search'),choices=el('div',null,'member-invite-list'),feedback=el('p','Loading friends…','member-notice'),chosen=new Set(),groupTitle=field('Group name (optional)'),submit=button('Start conversation',()=>action(async()=>{
    if(!chosen.size)return;submit.disabled=true;
    try{const result=await request('threads',{members:[...chosen],title:groupTitle.value});d.close();active=result.thread;openMobile=true;switchTo('messages');}catch(e){feedback.textContent=e.message;submit.disabled=false;}
   }));
   head.append(el('h2','New conversation'),iconButton('Close','×',()=>d.close()));groupTitle.maxLength=60;groupTitle.hidden=true;submit.disabled=true;
   body.append(search,choices,groupTitle,feedback,submit);d.append(head,body);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.addEventListener('keydown',e=>{if(e.key==='Escape')d.close();});d.show();
   let friends=[];
   function draw(){choices.replaceChildren();for(const f of friends.filter(f=>f.username.toLowerCase().includes(search.value.toLowerCase()))){const row=el('label',null,'dm-choice'),check=el('input');check.type='checkbox';check.checked=chosen.has(f.username);check.onchange=()=>{if(check.checked){if(chosen.size>=7){check.checked=false;return;}chosen.add(f.username);}else chosen.delete(f.username);submit.disabled=!chosen.size;groupTitle.hidden=chosen.size<2;};row.append(check,avatar(f.username),el('span',f.username));choices.append(row);}if(!choices.children.length)choices.append(el('p','No matching friends.','member-notice'));}
   search.oninput=draw;request('people').then(data=>{if(!d.isConnected)return;friends=data.friends.filter(f=>f.accepted);feedback.textContent='Select up to seven friends.';draw();search.focus();}).catch(e=>feedback.textContent=e.message);
  }
  function drawThreads(){
   const q=threadSearch.value.trim().toLowerCase();list.replaceChildren();
   for(const t of currentThreads.filter(t=>threadName(t,user).toLowerCase().includes(q))){
    const name=threadName(t,user),b=button('',()=>{if(active===t.id){openMobile=true;layout.classList.add('dm-open');return;}active=t.id;openMobile=true;switchTo('messages');});b.className='dm-thread';b.classList.toggle('active',active===t.id);b.setAttribute('aria-current',active===t.id?'true':'false');
    const copy=el('span',null,'dm-thread-copy');copy.append(el('strong',name),el('small',t.kind==='group'?t.members.length+' members':'Direct message'));b.append(avatar(name),copy);
    if(t.unread)b.append(el('span',String(Math.min(99,t.unread)),'dm-unread'));list.append(b);
   }
   if(!list.children.length)list.append(el('p',q?'No matching conversations.':'No conversations yet.','member-notice'));
  }
  threadSearch.oninput=drawThreads;
  function drawHeader(t){
   const name=threadName(t,user),identity=el('div',null,'dm-header-identity'),copy=el('div');copy.append(el('h2',name),el('small',t.kind==='group'?t.members.length+' members':'Direct message'));identity.append(avatar(name),copy);
   const tools=el('div',null,'dm-header-tools'),find=field('Find in recent messages','','search');find.className='dm-find';find.hidden=!searching;find.value=findQuery;
   find.oninput=()=>{findQuery=find.value.trim().toLowerCase();drawMessages(currentPage,true);};
   const searchBtn=iconButton('Search recent messages','⌕',()=>{searching=!searching;find.hidden=!searching;if(searching)find.focus();else{findQuery='';find.value='';drawMessages(currentPage,true);}});
   tools.append(searchBtn);
   if(t.kind==='direct'){const other=t.members.find(n=>n!==user.username);if(other)tools.append(iconButton('Member actions and game invites','⋯',()=>openMember(other)));}
   else tools.append(iconButton('Leave group','↪',()=>action(async()=>{if(confirm('Leave this group?')){await request('leave',{thread:t.id});active=null;switchTo('messages');}})));
   heading.replaceChildren(iconButton('Back to conversations','‹',()=>{openMobile=false;layout.classList.remove('dm-open');},'dm-back'),identity,find,tools);
  }
  function drawMessages(messages,force=false){
   const nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<100||!signature,oldTop=log.scrollTop;
   const visible=findQuery?messages.filter(m=>m.text.toLowerCase().includes(findQuery)||m.username.toLowerCase().includes(findQuery)):messages;
   const byId=new Map(messages.map(m=>[m.id,m]));log.replaceChildren();let prev=null;
   for(const m of visible){
    if(!prev||localDay(prev.created)!==localDay(m.created)){const day=el('div',new Date(m.created).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'}),'dm-date');log.append(day);}
    const grouped=!!prev&&prev.username===m.username&&localDay(prev.created)===localDay(m.created)&&m.created-prev.created<=300000&&!m.replyTo&&!findQuery;
    const article=el('article',null,'dm-message'+(grouped?' grouped':'')+(m.mine?' mine':''));article.dataset.messageId=m.id;
    const face=iconButton('Member actions', '',()=>openMember(m.username),'dm-message-avatar');face.append(avatar(m.username));face.disabled=m.mine;
    const content=el('div',null,'dm-message-body'),meta=el('div',null,'dm-meta'),author=button(m.username,()=>openMember(m.username));author.className='dm-author';author.disabled=m.mine;
    const time=el('time',new Date(m.created).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));time.dateTime=new Date(m.created).toISOString();meta.append(author,time);
    if(!grouped)content.append(meta);else article.setAttribute('aria-label',m.username+' · '+time.textContent);
    if(m.replyTo){const quoted=byId.get(m.replyTo);const quote=button('↳ '+(quoted?quoted.username+': '+quoted.text.slice(0,100):'Earlier message'),()=>{const target=[...log.querySelectorAll('.dm-message')].find(n=>n.dataset.messageId===m.replyTo);if(target){target.scrollIntoView({block:'center'});target.classList.add('dm-highlight');setTimeout(()=>target.classList.remove('dm-highlight'),1200);}});quote.className='dm-quote';content.append(quote);}
    const invitation=parseGameInvite(m.text);
    if(invitation&&initial.onGame)content.append(inviteCard(invitation,m.mine,api,initial.onGame));else{const body=messageText(m.text,user.username);body.className='dm-text';if(!m.mine&&body.querySelector('.mention-me'))article.classList.add('mentioned-me');if(m.edited)body.append(el('small',' (edited)','dm-edited'));content.append(body);}
    const reactions=el('div',null,'dm-reactions');
    const react=emoji=>action(async()=>{const r=m.reactions?.find(x=>x.emoji===emoji);await request('message',{id:m.id,action:'react',emoji,remove:!!r?.mine});await load();});
    for(const r of m.reactions||[]){const b=button(r.emoji+' '+r.count,()=>react(r.emoji));b.className='dm-reaction'+(r.mine?' active':'');b.setAttribute('aria-pressed',String(!!r.mine));reactions.append(b);}
    if(reactions.children.length)content.append(reactions);
    const tools=el('div',null,'dm-message-tools'),more=el('details',null,'dm-more'),summary=el('summary','⋯'),menu=el('div',null,'dm-menu'),reactionMenu=el('details',null,'dm-more'),reactionSummary=el('summary','☺'),reactionChoices=el('div',null,'dm-menu dm-reaction-menu');
    summary.title='Message actions';summary.setAttribute('aria-label','Message actions');reactionSummary.title='React';reactionSummary.setAttribute('aria-label','React to message');
    for(const emoji of emojis)reactionChoices.append(button(emoji,()=>{reactionMenu.open=false;react(emoji);}));
    reactionMenu.append(reactionSummary,reactionChoices);
    const command=(label,fn)=>button(label,()=>{more.open=false;fn();});
    menu.append(command('Copy text',()=>action(()=>navigator.clipboard.writeText(m.text))));
    if(m.mine){if(!invitation)menu.append(command('Edit message',()=>updateReply(m,true)));menu.append(command('Delete message',()=>action(async()=>{if(confirm('Delete this message?')){await request('message',{id:m.id,action:'delete'});await load();}})));}
    else menu.append(command('Report message',()=>action(async()=>{const reason=prompt('Why are you reporting this message?');if(reason){await request('message',{id:m.id,action:'report',reason});notice.textContent='Report sent to moderators.';}})));
    more.append(summary,menu);tools.append(iconButton('Reply','↶',()=>updateReply(m,false)),reactionMenu,more);
    article.append(face,content,tools);log.append(article);prev=m;
   }
   if(!visible.length){const placeholder=el('div',null,'dm-log-empty');placeholder.append(el('strong',findQuery?'No results':'Start the conversation'),el('p',findQuery?'Search covers the latest loaded messages.':'Say hello or send an invitation to play.'));log.append(placeholder);}
   if(nearBottom&&!findQuery)log.scrollTop=log.scrollHeight;else log.scrollTop=oldTop;
   jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;
  }
  async function load(){
   const seq=++requestSeq,data=await request('threads');if(!live(token)||seq<lastApplied)return;lastApplied=seq;currentThreads=data.threads;
   if(!active||!currentThreads.some(t=>t.id===active))active=currentThreads[0]?.id||null;
   const nextThreadSig=JSON.stringify([active,currentThreads]);if(nextThreadSig!==threadSig){threadSig=nextThreadSig;drawThreads();}
   const t=currentThreads.find(t=>t.id===active);empty.hidden=!!t;heading.hidden=!t;footer.hidden=!t;log.hidden=!t;
   if(!t)return;
   if(threadId!==t.id){threadId=t.id;if(openMobile)layout.classList.add('dm-open');text.value=dmDrafts.get(draftKey())||'';signature='';resetReply();}
   if(headerId!==t.id){headerId=t.id;drawHeader(t);}
   const current=t.id,page=await request('messages?thread='+encodeURIComponent(current));if(!live(token)||active!==current||seq<lastApplied)return;
   lastApplied=seq;typing.textContent=page.typing.length?page.typing.join(', ')+' typing…':'';
   const sig=JSON.stringify(page.messages);
   if(sig!==signature&&!log.querySelector('details[open]')){currentPage=page.messages;drawMessages(currentPage);signature=sig;}
   const last=page.messages.at(-1);if(t.unread&&last&&document.hasFocus()&&!document.hidden&&log.scrollHeight-log.scrollTop-log.clientHeight<100)await request('read',{thread:current,at:last.created});
  }
  composer.onsubmit=e=>{e.preventDefault();if(sending||!active||!text.value.trim())return;sending=true;resize();const current=active,value=text.value,edit=editing,reply=replyTo;action(async()=>{try{await request(edit?'message':'send',edit?{id:edit,action:'edit',text:value}:{thread:current,text:value,replyTo:reply});if(live(token)){text.value=edit?editDraft:'';if(!edit)dmDrafts.delete(draftKey());resetReply();await load();log.scrollTop=log.scrollHeight;}}finally{sending=false;resize();}});};
  text.onkeydown=e=>{if(e.key==='Escape'){resetReply(true);return;}if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();composer.requestSubmit();}else if(e.key==='ArrowUp'&&!text.value&&!editing){const last=[...currentPage].reverse().find(m=>m.mine&&!parseGameInvite(m.text));if(last){e.preventDefault();updateReply(last,true);}}};
  text.oninput=()=>{resize();if(!editing)dmDrafts.set(draftKey(),text.value);if(active&&Date.now()-typingAt>3000){typingAt=Date.now();request('typing',{thread:active}).catch(()=>{});}};
  log.addEventListener('scroll',()=>{jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;},{passive:true});
  threadRefresh=load;await load();
 }
 async function reports(token){const data=await request('reports');if(!live(token))return;content.append(el('h2','Private message reports'));for(const r of data.reports){const card=el('article',null,'c12-message');card.append(el('strong',r.username),el('p',r.snapshot),el('p','Reason: '+r.reason),button('Resolve',()=>action(async()=>{await request('reports',{id:r.id,action:'resolve'});switchTo('reports');})));content.append(card);}if(!data.reports.length)content.append(el('p','No open reports.'));}
 const timer=setInterval(()=>{if(!root.isConnected||disposed){clearInterval(timer);return;}if(document.hidden)return;if(Date.now()-heartbeat>30000){heartbeat=Date.now();request('presence',{}).catch(()=>{});}if(threadRefresh&&!loading){loading=true;const refresh=threadRefresh;action(async()=>{try{await refresh();}finally{loading=false;}});}},4000);
 heartbeat=Date.now();request('presence',{}).catch(()=>{});switchTo('messages');
}
