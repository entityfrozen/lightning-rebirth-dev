const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,cls='chroma-action')=>{const b=el('button',text,cls);b.type='button';return b;};
const roleName=r=>({user:'Member',admin:'Admin',moderator:'Moderator',community_manager:'Community manager',account_manager:'Account manager',support_agent:'Support'})[r]||'Member';
const conversations=new Map();
function shell(stage,title,subtitle){
 const section=el('section',null,'social-shell'),head=el('header',null,'social-head'),body=el('div',null,'social-body');
 head.append(el('h1',title),el('p',subtitle));section.append(head,body);stage.append(section);return {section,head,body};
}
function composer(placeholder){
 const form=el('form',null,'social-composer'),input=el('textarea'),send=el('button','Send','chroma-action');
 input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);input.rows=2;input.required=true;send.type='submit';
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit();}});
 form.append(input,send);return {form,input,send};
}
function sourceLink(source){
 const link=el('a',source.title||source.url,'social-source');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';return link;
}
export function mountAI(stage,api,user){
 const {section,head,body}=shell(stage,'Chroma AI','A place to ask, write and explore.');
 const tools=el('div',null,'social-tools'),toggle=el('input'),label=el('label',' Search the web'),reset=button('New conversation','chroma-action secondary');
 toggle.type='checkbox';label.prepend(toggle);tools.append(label,reset);head.append(tools);
 const log=el('div',null,'social-log'),notice=el('p',null,'social-notice'),{form,input,send}=composer('Ask anything…');input.maxLength=4000;
 body.append(log,notice,form);
 let history=conversations.get(user.id)||[];conversations.set(user.id,history);
 let busy=false;
 function draw(){
  log.replaceChildren();
  if(!history.length){const welcome=el('div',null,'social-empty');welcome.append(el('h2','What are you working on?'),el('p','Ask a question or enable web search for current information.'));log.append(welcome);}
  for(const item of history){const msg=el('article',null,'social-message '+item.role);msg.append(el('strong',item.role==='user'?'You':'Chroma'),el('p',item.content));if(item.sources?.length){const refs=el('div',null,'social-sources');for(const s of item.sources)refs.append(sourceLink(s));msg.append(refs);}log.append(msg);}
  log.scrollTop=log.scrollHeight;
 }
 reset.onclick=()=>{if(busy)return;history.length=0;notice.textContent='';draw();};
 api('/api/ai/status').then(x=>{if(!section.isConnected)return;toggle.disabled=!x.search;label.title=x.search?'':'Web search is not configured';if(!x.ai){notice.textContent='AI is not configured yet. Contact an administrator.';send.disabled=true;}}).catch(e=>{notice.textContent=e.message;});
 form.onsubmit=async e=>{e.preventDefault();const content=input.value.trim();if(!content||busy)return;
  busy=true;send.disabled=reset.disabled=true;history.push({role:'user',content});input.value='';draw();notice.textContent='Thinking…';
  const messages=history.slice(-15).map(({role,content})=>({role,content:content.slice(0,4000)}));
  while(messages.reduce((n,x)=>n+x.content.length,0)>10000&&messages.length>1)messages.shift();
  try{const result=await api('/api/ai',{messages,search:toggle.checked});history.push({role:'assistant',content:result.answer,sources:result.sources});if(history.length>50)history.splice(0,history.length-50);notice.textContent='';}
  catch(err){history.pop();input.value=content;notice.textContent=err.message;}
  finally{busy=false;send.disabled=reset.disabled=false;if(section.isConnected){draw();input.focus();}}
 };
 draw();
}
export function mountChat(stage,api,user){
 const {section,head,body}=shell(stage,'Chat','Hang out with the Chroma community.');
 const nav=el('nav',null,'social-channels'),log=el('div',null,'social-log'),notice=el('p',null,'social-notice'),{form,input,send}=composer('Message #general');input.maxLength=2000;
 let channel='general',signature='',loading=false,generation=0;
 for(const name of ['general','help','off-topic']){const b=button('# '+name,'social-channel');b.onclick=()=>{if(channel===name)return;channel=name;generation++;signature='';input.placeholder='Message #'+name;input.setAttribute('aria-label',input.placeholder);for(const x of nav.children)x.classList.toggle('active',x===b);log.replaceChildren();refresh();};b.classList.toggle('active',name===channel);nav.append(b);}
 head.append(nav);body.append(log,notice,form);
 async function refresh(){
  if(!section.isConnected||loading)return;loading=true;const token=generation;
  try{const data=await api('/api/chat?channel='+encodeURIComponent(channel));if(!section.isConnected||token!==generation)return;notice.textContent='';
   const next=JSON.stringify(data.messages);if(next===signature)return;signature=next;
   const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<100;log.replaceChildren();
   if(!data.messages.length)log.append(el('p','No messages yet. Start the conversation.','social-empty'));
   for(const item of data.messages){const row=el('article',null,'community-message'),avatar=el('span',(item.username||'?')[0].toUpperCase(),'social-avatar'),wrap=el('div'),meta=el('div',null,'social-meta');meta.append(el('strong',item.username),el('span',roleName(item.role),'social-role'),el('time',new Date(item.createdAt).toLocaleString()));wrap.append(meta,el('p',item.text));row.append(avatar,wrap);
    if(data.canModerate||item.userId===user.id){const remove=button('Delete','social-delete');remove.onclick=async()=>{if(!confirm('Delete this message?'))return;try{await api('/api/chat/delete',{id:item.id});signature='';refresh();}catch(e){notice.textContent=e.message;}};row.append(remove);}log.append(row);}
   if(bottom)log.scrollTop=log.scrollHeight;
  }catch(e){if(section.isConnected)notice.textContent=e.message;}finally{loading=false;if(token!==generation&&section.isConnected)refresh();}
 }
 form.onsubmit=async e=>{e.preventDefault();const text=input.value.trim();if(!text)return;send.disabled=true;try{await api('/api/chat',{channel,text});input.value='';signature='';refresh();}catch(e){notice.textContent=e.message;}finally{send.disabled=false;input.focus();}};
 refresh();const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);return;}refresh();},3000);
}
