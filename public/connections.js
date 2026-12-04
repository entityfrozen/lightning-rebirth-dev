const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn)=>{const b=el('button',text,'c12-button');b.type='button';b.onclick=fn;return b;};
const field=(name,value='',type='text')=>{const n=el('input');n.type=type;n.value=value;n.placeholder=name;n.setAttribute('aria-label',name);return n;};
const option=(label,values,value)=>{const wrap=el('label',label),select=el('select');for(const [key,name] of values){const item=el('option',name);item.value=key;select.append(item);}select.value=value;wrap.append(select);return {wrap,select};};
export function mountConnections(stage,api,user,back){
 const root=el('section',null,'c12-shell'),nav=el('nav',null,'c12-nav'),content=el('div',null,'c12-content'),notice=el('p','','c12-notice');
 root.append(nav,notice,content);stage.append(root);
 let tab='messages',active=null,epoch=0,loading=false,disposed=false,typingAt=0,threadRefresh=null,heartbeat=0;
 const request=(path,data)=>api('/api/connections/'+path,data);
 const live=token=>!disposed&&root.isConnected&&epoch===token;
 const action=async(fn)=>{notice.textContent='';try{await fn();}catch(e){if(root.isConnected)notice.textContent=e.message;}};
 function switchTo(next){tab=next;epoch++;threadRefresh=null;content.replaceChildren();notice.textContent='';for(const b of nav.children)b.classList.toggle('active',b.dataset.tab===tab);const token=epoch;action(()=>next==='messages'?messages(token):next==='people'?people(token):next==='profile'?profile(token):reports(token));}
 nav.append(button('← Community',()=>{disposed=true;clearInterval(timer);root.remove();back();}));
 for(const [key,name] of [['messages','Messages'],['people','Friends'],['profile','My profile'],...(['admin','moderator','community_manager'].includes(user.role)?[['reports','Reports']]:[])]){const b=button(name,()=>switchTo(key));b.dataset.tab=key;nav.append(b);}
 async function people(token){
  const search=field('Find a username'),find=button('Search',()=>action(load)),list=el('div',null,'c12-list'),profileBox=el('div',null,'c12-profile-preview');
  content.append(el('h2','People'),search,find,list,profileBox);
  async function preview(name){const data=await request('profile?name='+encodeURIComponent(name));if(!live(token))return;profileBox.replaceChildren();const card=el('div',null,'c12-profile-card');if(data.profile){card.dataset.banner=data.profile.banner;card.style.setProperty('--profile-accent',data.profile.accent);card.append(el('span',name.slice(0,2).toUpperCase(),'c12-avatar'),el('h3',name),el('p',data.profile.bio||'No bio yet.'));}else card.append(el('h3',name),el('p','Private profile'));card.append(el('small',data.online?'Online':'Status unavailable'));profileBox.append(card);}
  async function change(path,username,kind){await request(path,{username,action:kind});await load();}
  async function load(){const data=await request('people?q='+encodeURIComponent(search.value.trim()));if(!live(token))return;list.replaceChildren();
   const row=(name,status)=>{const n=el('div',null,'c12-person');n.append(button(name,()=>action(()=>preview(name))),el('small',status));list.append(n);return n;};
   list.append(el('h3','Search results'));for(const p of data.matches){const n=row(p.username,'Member');n.append(button('Request',()=>action(()=>change('friend',p.username,'request'))),button('Block',()=>action(()=>change('block',p.username,'add'))));}
   list.append(el('h3','Friends & requests'));for(const p of data.friends){const n=row(p.username,p.accepted?(p.online?'Online':'Friend'):p.outgoing?'Request sent':'Incoming request');if(p.accepted)n.append(button('Message',()=>action(async()=>{const t=await request('threads',{members:[p.username]});active=t.thread;switchTo('messages');})));else if(!p.outgoing)n.append(button('Accept',()=>action(()=>change('friend',p.username,'accept'))));n.append(button(p.accepted?'Remove':'Cancel / decline',()=>action(()=>change('friend',p.username,'remove'))),button('Block',()=>action(()=>change('block',p.username,'add'))));}
   list.append(el('h3','Blocked'));for(const p of data.blocks)row(p.username,'Blocked').append(button('Unblock',()=>action(()=>change('block',p.username,'remove'))));
  }
  search.onkeydown=e=>{if(e.key==='Enter')action(load);};await load();
 }
 async function profile(token){
  const data=await request('profile');if(!live(token))return;const p=data.profile,card=el('div',null,'c12-profile-card'),bio=el('textarea');bio.value=p.bio;bio.maxLength=240;bio.placeholder='About you';bio.setAttribute('aria-label','Bio');
  const accent=field('Accent',p.accent,'color'),banner=option('Banner',[['night','Night'],['aurora','Aurora'],['ember','Ember'],['ocean','Ocean']],p.banner),visibility=option('Profile visibility',[['members','Members'],['friends','Friends'],['private','Only me']],p.visibility),dm=option('Direct messages',[['friends','Friends only'],['nobody','Nobody']],p.dm_policy),presence=el('input');presence.type='checkbox';presence.checked=!!p.presence;const label=el('label','Show online status');label.append(presence);
  const preview=()=>{card.dataset.banner=banner.select.value;card.style.setProperty('--profile-accent',accent.value);card.replaceChildren(el('span',user.username.slice(0,2).toUpperCase(),'c12-avatar'),el('h2',user.username),el('p',bio.value||'No bio yet.'));};
  bio.oninput=accent.oninput=banner.select.onchange=preview;preview();
  content.append(card,bio,el('label','Accent color'),accent,banner.wrap,visibility.wrap,dm.wrap,label,button('Save profile',()=>action(async()=>{await request('profile',{bio:bio.value,accent:accent.value,banner:banner.select.value,visibility:visibility.select.value,dm_policy:dm.select.value,presence:presence.checked});notice.textContent='Profile saved.';})));
 }
 async function messages(token){
  const layout=el('div',null,'c12-messenger'),side=el('aside',null,'c12-threads'),panel=el('div',null,'c12-conversation'),list=el('div',null,'c12-list'),heading=el('h2','Messages'),log=el('div',null,'c12-log'),typing=el('p','','c12-typing'),composer=el('form',null,'c12-compose'),text=el('textarea'),send=el('button','Send','c12-button'),replyBar=el('p','','c12-typing');
  let replyTo=null,editing=null,sending=false,signature='',currentThreads=[];
  text.maxLength=2000;text.placeholder='Write a message';text.setAttribute('aria-label','Message');send.type='submit';composer.append(text,send);
  side.append(el('h2','Conversations'),button('New conversation',()=>action(async()=>{
   const raw=prompt('Friend usernames, separated by commas.');if(!raw)return;const members=raw.split(',').map(n=>n.trim()).filter(Boolean),title=members.length>1?prompt('Group name (optional)')||'':'';
   const result=await request('threads',{members,title});active=result.thread;switchTo('messages');
  })),list);
  panel.append(heading,log,typing,replyBar,composer);layout.append(side,panel);content.append(layout);
  const resetReply=()=>{replyTo=null;editing=null;replyBar.replaceChildren();send.textContent='Send';};
  const updateReply=(m,edit)=>{replyTo=edit?null:m.id;editing=edit?m.id:null;if(edit)text.value=m.text;replyBar.replaceChildren(el('span',(edit?'Editing ':'Replying to ')+m.username),button('Cancel',()=>{if(editing)text.value='';resetReply();}));send.textContent=edit?'Save':'Send';text.focus();};
  async function load(){
   const data=await request('threads');if(!live(token))return;currentThreads=data.threads;list.replaceChildren();
   for(const t of currentThreads){const name=t.title||t.members.filter(n=>n!==user.username).join(', ')||'Conversation',b=button(name+(t.unread?' · '+t.unread:''),()=>{active=t.id;switchTo('messages');});b.classList.toggle('active',active===t.id);list.append(b);}
   if(!active||!currentThreads.some(t=>t.id===active)){active=currentThreads[0]?.id||null;}
   if(!active){heading.textContent='No conversations yet';composer.hidden=true;return;}
   composer.hidden=false;const current=active,t=currentThreads.find(t=>t.id===current);heading.replaceChildren(el('span',t.title||t.members.filter(n=>n!==user.username).join(', ')));
   if(t.kind==='group')heading.append(button('Leave group',()=>action(async()=>{if(!confirm('Leave this group?'))return;await request('leave',{thread:current});active=null;switchTo('messages');})));
   const page=await request('messages?thread='+encodeURIComponent(current));if(!live(token)||active!==current)return;
   typing.textContent=page.typing.length?page.typing.join(', ')+' typing…':'';
   const sig=JSON.stringify(page.messages);
   if(sig!==signature){const nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<90||!signature;signature=sig;log.replaceChildren();
    const byId=new Map(page.messages.map(m=>[m.id,m]));
    for(const m of page.messages){
     const article=el('article',null,'c12-message'+(m.mine?' mine':'')),meta=el('div',null,'c12-meta');meta.append(el('strong',m.username),el('small',new Date(m.created).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+(m.edited?' · edited':'')));
     article.append(meta);if(m.replyTo)article.append(el('small',byId.has(m.replyTo)?'↳ '+byId.get(m.replyTo).text.slice(0,80):'↳ Earlier message','c12-quote'));article.append(el('p',m.text));
     const tools=el('div',null,'c12-tools');tools.append(button('Reply',()=>updateReply(m,false)));
     if(m.mine)tools.append(button('Edit',()=>updateReply(m,true)),button('Delete',()=>action(async()=>{if(confirm('Delete this message?')){await request('message',{id:m.id,action:'delete'});await load();}})));
     else tools.append(button('Report',()=>action(async()=>{const reason=prompt('Why are you reporting this message?');if(reason){await request('message',{id:m.id,action:'report',reason});notice.textContent='Report sent to moderators.';}})));
     for(const emoji of ['👍','❤️','😂','🎉','👀']){const react=m.reactions?.find(r=>r.emoji===emoji);tools.append(button(emoji+(react?' '+react.count:''),()=>action(async()=>{await request('message',{id:m.id,action:'react',emoji,remove:!!react?.mine});await load();})));}
     article.append(tools);log.append(article);
    }
    if(nearBottom)log.scrollTop=log.scrollHeight;
   }
   const last=page.messages.at(-1);if(t.unread&&last&&document.hasFocus()&&!document.hidden)await request('read',{thread:current,at:last.created});
  }
  composer.onsubmit=e=>{e.preventDefault();if(sending||!active||!text.value.trim())return;sending=true;const current=active,value=text.value;action(async()=>{try{await request(editing?'message':'send',editing?{id:editing,action:'edit',text:value}:{thread:current,text:value,replyTo});if(live(token)){text.value='';resetReply();await load();}}finally{sending=false;}});};
  text.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();composer.requestSubmit();}};
  text.oninput=()=>{if(active&&Date.now()-typingAt>3000){typingAt=Date.now();request('typing',{thread:active}).catch(()=>{});}};
  threadRefresh=load;await load();
 }
 async function reports(token){const data=await request('reports');if(!live(token))return;content.append(el('h2','Private message reports'));for(const r of data.reports){const card=el('article',null,'c12-message');card.append(el('strong',r.username),el('p',r.snapshot),el('p','Reason: '+r.reason),button('Resolve',()=>action(async()=>{await request('reports',{id:r.id,action:'resolve'});switchTo('reports');})));content.append(card);}if(!data.reports.length)content.append(el('p','No open reports.'));}
 const timer=setInterval(()=>{if(!root.isConnected||disposed){clearInterval(timer);return;}if(document.hidden)return;if(Date.now()-heartbeat>30000){heartbeat=Date.now();request('presence',{}).catch(()=>{});}if(threadRefresh&&!loading){loading=true;const refresh=threadRefresh;action(async()=>{try{await refresh();}finally{loading=false;}});}},4000);
 heartbeat=Date.now();request('presence',{}).catch(()=>{});switchTo('messages');
}
