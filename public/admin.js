const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(label,action,kind='secondary')=>{const b=el('button',label,'chroma-action '+kind);b.type='button';b.onclick=action;return b;};
const field=(label,control)=>{const wrap=el('label',label);wrap.append(control);return wrap;};
const input=(type='text',value='')=>{const n=el('input',null,'chroma-field');n.type=type;n.value=value;return n;};
const select=(items,value)=>{const n=el('select',null,'chroma-field');for(const [id,label] of items){const o=el('option',label);o.value=id;n.append(o);}n.value=value;return n;};
const pretty=r=>r.replaceAll('_',' ');
const stamp=value=>value?new Date(value).toLocaleString():'—';
export function mountAdmin(stage,api,user,mountGallery){
 const root=el('section',null,'admin-shell'),head=el('header',null,'admin-heading'),nav=el('nav',null,'admin-tabs'),status=el('p',null,'admin-status'),body=el('div',null,'admin-stack');
 head.append(el('h1','Administration'),el('p','Manage Chroma accounts, community safety and integrations.'));
 status.setAttribute('role','status');root.append(head,nav,status,body);stage.append(root);
 const admin=user.role==='admin',staff=['admin','moderator','community_manager'].includes(user.role);
 const sections=[...(admin||user.role==='account_manager'?[['requests','Requests']]:[]),...(admin?[['accounts','Accounts'],['providers','API keys'],['embedding','Embedding']]:[]),...(staff?[['moderation','Moderation']]:[]),...(admin?[['artwork','Privacy artwork'],['audit','Audit log']]:[])];
 let active='',revision=0;
 function message(text,error=false){status.textContent=text;status.classList.toggle('error',error);}
 function card(title,description){const box=el('section',null,'admin-card');box.append(el('h2',title));if(description)box.append(el('p',description,'admin-muted'));body.append(box);return box;}
 async function mutate(b,path,payload,refresh=true){b.disabled=true;try{await api(path,payload);if(refresh)await load(active);message('Saved.');return true;}catch(e){message(e.message,true);return false;}finally{b.disabled=false;}}
 async function load(section){
  active=section;const rev=++revision;body.replaceChildren();message('Loading…');for(const b of nav.children)b.classList.toggle('active',b.dataset.section===section);
  const live=()=>root.isConnected&&rev===revision;
  try{
   if(section==='requests'){
    const {accounts}=await api('/api/admin/accounts/pending');if(!live())return;
    const box=card('Pending requests',accounts.length+' awaiting review');
    for(const a of accounts){const row=el('div',null,'account-row');row.append(el('span',a.username));for(const action of ['approve','reject']){const b=button(action==='approve'?'Approve':'Reject',()=>{if(action==='reject'&&!confirm('Reject '+a.username+'?'))return;mutate(b,'/api/admin/accounts/decision',{id:a.id,action});},action==='reject'?'danger':'');row.append(b);}box.append(row);}
   }
   if(section==='accounts'){
    const data=await api('/api/admin/accounts');if(!live())return;
    const summary=el('div',null,'admin-summary');summary.append(el('span',data.accounts.length+' accounts'),el('span',data.accounts.filter(a=>a.active).length+' active'),el('span',data.accounts.filter(a=>a.role==='admin').length+' admins'));body.append(summary);
    const tools=el('div',null,'admin-controls'),search=input('search'),roleFilter=select([['','All roles'],...data.roles.map(r=>[r,pretty(r)])],'');search.placeholder='Search usernames';search.setAttribute('aria-label','Search usernames');roleFilter.setAttribute('aria-label','Filter by role');tools.append(search,roleFilter);body.append(tools);
    const list=el('div',null,'admin-stack');body.append(list);
    function draw(){list.replaceChildren();for(const a of data.accounts.filter(a=>a.username.toLowerCase().includes(search.value.trim().toLowerCase())&&(!roleFilter.value||a.role===roleFilter.value))){
      const details=el('details',null,'admin-card'),form=el('form',null,'chroma-form');details.append(el('summary',a.username+' · '+pretty(a.role)+' · '+(a.active?'Active':a.status||'Disabled')));
      const name=input('text',a.username),role=select(data.roles.map(r=>[r,pretty(r)]),a.role),enabled=input('checkbox'),password=input('password');enabled.checked=a.enabled;password.autocomplete='new-password';password.placeholder='Leave empty to keep current password';name.required=true;name.maxLength=20;
      const protectedAccount=a.id===user.id||a.role==='admin';role.disabled=protectedAccount||!a.approved;enabled.disabled=protectedAccount;password.disabled=protectedAccount;name.disabled=protectedAccount;
      const check=field('Enabled',enabled);check.className='admin-check';const save=el('button','Save account','chroma-action');save.type='submit';save.disabled=protectedAccount;
      form.append(field('Username',name),field('Role',role),check,field('Reset password',password),save);
      form.onsubmit=async e=>{e.preventDefault();if(protectedAccount)return;const payload={id:a.id,username:name.value,enabled:enabled.checked};if(!role.disabled&&role.value!==a.role)payload.role=role.value;if(password.value)payload.password=password.value;await mutate(save,'/api/admin/accounts/update',payload);password.value='';};
      const actions=el('div',null,'admin-controls');const revoke=button('Sign out everywhere',()=>{if(confirm('Revoke sessions for '+a.username+'?'))mutate(revoke,'/api/admin/accounts/revoke',{id:a.id});});const remove=button('Delete account',()=>{const value=prompt('Permanently delete '+a.username+'? Type their username to confirm. Their old chat messages remain.');if(value===a.username)mutate(remove,'/api/admin/accounts/delete',{id:a.id,confirm:value});},'danger');revoke.disabled=remove.disabled=protectedAccount;actions.append(revoke,remove);details.append(form,actions);if(protectedAccount)details.append(el('p','Protected administrator account.','admin-muted'));list.append(details);
    }if(!list.children.length)list.append(el('p','No matching accounts.','admin-muted'));}
    search.oninput=roleFilter.onchange=draw;draw();
   }
   if(section==='providers'){
    const data=await api('/api/admin/providers');if(!live())return;
    for(const p of data.providers){const box=card(p.name==='nvidia'?'NVIDIA · AI':'Tavily · Web search',p.configured?'Configured · '+p.source:'Not configured');const form=el('form',null,'chroma-form'),key=input('password');key.autocomplete='new-password';key.placeholder='Paste a new API key';key.required=true;key.maxLength=512;const save=el('button','Save API key','chroma-action');save.type='submit';save.disabled=!data.secureStorage;form.append(field('API key (write-only)',key),save);form.onsubmit=async e=>{e.preventDefault();const value=key.value;key.value='';await mutate(save,'/api/admin/providers',{provider:p.name,action:'set',key:value});};box.append(form);if(p.source==='admin'){const remove=button('Remove saved key',()=>{if(confirm('Remove the saved '+p.name+' key?'))mutate(remove,'/api/admin/providers',{provider:p.name,action:'remove'});},'danger');box.append(remove);}if(!data.secureStorage)box.append(el('p','Encrypted storage is not configured. Saving is disabled.','admin-muted'));box.append(el('p','Keys are never displayed again. Removing a saved key restores any environment key.','admin-muted'));}
   }
   if(section==='embedding'){
    const data=await api('/api/admin/embedding');if(!live())return;
    const box=card('Trusted embed websites','Only add websites you control. Trusted pages can frame Chroma, including its sign-in screen. Other sites remain blocked.');
    const form=el('form',null,'chroma-form'),origin=input('url');origin.placeholder='https://your-site.example';origin.required=true;origin.maxLength=300;const save=el('button','Allow website','chroma-action');save.type='submit';form.append(field('HTTPS origin',origin),save);form.onsubmit=e=>{e.preventDefault();mutate(save,'/api/admin/embedding',{action:'add',origin:origin.value});};box.append(form);
    for(const item of data.origins){const row=el('div',null,'account-row');const remove=button('Remove',()=>mutate(remove,'/api/admin/embedding',{action:'remove',origin:item}),'danger');row.append(el('span',item),remove);box.append(row);}
    if(!data.origins.length)box.append(el('p','Embedding is currently disabled.','admin-muted'));
    const snippet=card('Embed code','Add this to an approved website. Embedded users sign in separately; browser privacy settings may affect availability.');
    const code=el('textarea',null,'chroma-field');code.readOnly=true;code.rows=4;code.style.width='100%';code.value='<iframe src="https://chroma-staging.perissological.workers.dev/" title="Chroma" style="width:100%;height:700px;border:0" allow="fullscreen" allowfullscreen></iframe>';snippet.append(code);
    const copy=button('Copy embed code',async()=>{try{await navigator.clipboard.writeText(code.value);message('Copied.');}catch{code.select();message('Select and copy the code manually.');}});snippet.append(copy);
   }
   if(section==='moderation'){
    const data=await api('/api/admin/moderation');if(!live())return;const users=card('Chat access','Mute members without disabling their account.');const filter=input('search');filter.placeholder='Find member';users.append(filter);const list=el('div');users.append(list);
    const draw=()=>{list.replaceChildren();for(const a of data.members.filter(x=>x.username.toLowerCase().includes(filter.value.toLowerCase()))){const row=el('div',null,'account-row');const duration=select([['15','15 minutes'],['60','1 hour'],['1440','1 day'],['10080','7 days'],['0','Unmute']],'60');const action=button('Apply',()=>mutate(action,'/api/admin/accounts/mute',{id:a.id,minutes:Number(duration.value)}));action.disabled=a.id===user.id||a.role==='admin'||(!admin&&a.role!=='user');row.append(el('span',a.username+(Number(a.mutedUntil)>Date.now()?' · Muted until '+stamp(Number(a.mutedUntil)):'')+' · '+pretty(a.role)),duration,action);list.append(row);}};filter.oninput=draw;draw();
    const messages=card('Recent messages','Latest 100 across all community channels.');for(const m of data.messages){const row=el('div',null,'admin-card');row.append(el('h3',m.username+' · #'+m.channel),el('p',m.text),el('p',stamp(m.createdAt),'admin-muted'));const remove=button('Delete message',()=>{if(confirm('Delete this message?'))mutate(remove,'/api/chat/delete',{id:m.id});},'danger');row.append(remove);messages.append(row);}
   }
   if(section==='artwork')mountGallery(body);
   if(section==='audit'){const {entries}=await api('/api/admin/audit');if(!live())return;const box=card('Recent moderation activity','Latest 100 actions. API key values are never logged.');const list=el('div',null,'admin-audit');for(const item of entries){const row=el('div');row.append(el('strong',item.actor+' · '+item.action),el('p',item.target),el('time',stamp(item.createdAt)));list.append(row);}if(!entries.length)list.append(el('p','No actions recorded yet.','admin-muted'));box.append(list);}
   if(live())message('');
  }catch(e){if(live())message(e.message,true);}
 }
 for(const [id,label] of sections){const b=el('button',label);b.type='button';b.dataset.section=id;b.onclick=()=>load(id);nav.append(b);}if(sections.length)load(sections[0][0]);else message('Not authorized.',true);
}
