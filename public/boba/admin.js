import {$,$$,esc,ico,lic,api} from './common.js';
export function mountAdmin(root,user){
 root.innerHTML='<div class="set native-admin"><h1 class="r">Administration</h1><p class="native-admin-note">Manage Chroma’s providers, announcements and accounts.</p><div class="gt">AI providers</div><section class="grp gl g2"><form data-provider-form><div class="lr"><h3>NVIDIA API key <small data-nvidia></small></h3><label class="fld"><input type="password" name="nvidia" autocomplete="new-password" placeholder="Enter NVIDIA key" aria-label="NVIDIA API key"></label></div><div class="lr"><h3>Tavily API key <small data-tavily></small></h3><label class="fld"><input type="password" name="tavily" autocomplete="new-password" placeholder="Enter Tavily key" aria-label="Tavily API key"></label></div><div class="lr"><h3>NVIDIA model</h3><label class="fld"><input name="model" aria-label="NVIDIA model" maxlength="160"></label></div><div class="lr"><span class="native-admin-note">Keys are write-only. Empty fields leave saved keys unchanged.</span><button class="btn k s" type="submit">Save</button></div></form><div class="lr"><button class="btn s" data-test="nvidia">Test NVIDIA</button><button class="btn s" data-test="tavily">Test Tavily</button><button class="btn s" data-clear="nvidia">Clear NVIDIA</button><button class="btn s" data-clear="tavily">Clear Tavily</button></div><p class="msg native-admin-msg" data-provider-msg hidden></p></section><div class="gt">Announcements</div><section class="grp gl g2 native-announcements"><form data-announce><div class="lr"><div><h3>Publish an announcement</h3><small>Appears in #announcements with a live notification to connected members.</small></div></div><div class="lr"><label class="native-announce-editor"><textarea name="message" required maxlength="1500" rows="4" placeholder="Share an update with everyone…" aria-label="Announcement message"></textarea><small><span data-announce-length>0</span> / 1500</small></label></div><div class="lr"><label class="native-announce-pin"><input type="checkbox" name="pin"> Pin as the latest announcement</label><button class="btn k s" type="submit" data-publish>Publish announcement</button></div></form><p class="msg native-admin-msg" data-announce-msg role="status" hidden></p><div class="native-announce-history"><h3>Recent announcements</h3><div data-announce-list>Loading…</div></div></section><div class="gt">Pending approvals <span data-pending-summary></span></div><section class="grp gl g2 native-pending-section" aria-label="Pending account approvals"><div data-pending-list></div><p class="msg native-admin-msg" data-pending-msg role="status" aria-live="polite" hidden></p></section><div class="gt">Accounts</div><section class="grp gl g2"><div class="lr"><h3 data-count>Accounts</h3><button class="btn s" data-refresh>Refresh</button></div><div class="lr"><label class="fld"><input data-filter placeholder="Search accounts" aria-label="Search accounts"></label><select data-state aria-label="Account status"><option value="">All</option><option value="pending">Pending</option><option value="active">Active</option><option value="disabled">Disabled</option></select></div><div data-accounts></div></section><div class="gt">Create account</div><section class="grp gl g2"><form data-create><div class="lr"><h3>Username</h3><label class="fld"><input name="username" required maxlength="20" autocomplete="off"></label></div><div class="lr"><h3>Password</h3><label class="fld"><input name="password" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label></div><div class="lr"><h3>Role</h3><select name="role"></select></div><div class="lr"><button class="btn k s" type="submit">Create account</button></div></form><p class="msg native-admin-msg" data-account-msg hidden></p></section></div>';
 let data={accounts:[],roles:[],providers:{}};
 const $r=s=>$(s,root),msg=(sel,t)=>{const p=$r(sel);p.textContent=t||'';p.hidden=!t};
 const roleOptions=role=>data.roles.map(r=>'<option value="'+esc(r.id)+'"'+(r.id===role?' selected':'')+'>'+esc(r.label)+'</option>').join('');
 function paintAccounts(){const q=$r('[data-filter]').value.toLowerCase(),status=$r('[data-state]').value;const rows=data.accounts.filter(a=>a.username.toLowerCase().includes(q)&&(!status||(status==='active'?a.active:status==='pending'?a.status==='pending':!a.active&&a.status!=='pending')));$r('[data-count]').textContent=data.accounts.length+' accounts · '+(data.stats?.pending||0)+' pending';$r('[data-accounts]').innerHTML=rows.length?rows.map(a=>'<details class="native-admin-account"><summary><span class="native-person-icon">'+esc(a.username.slice(0,2).toUpperCase())+'</span><span><b>'+esc(a.username)+'</b><small>'+esc(a.role)+' · '+esc(a.active?'Active':a.status==='pending'?'Pending':'Disabled')+'</small></span><span class="native-admin-chevron">›</span></summary><form data-edit="'+esc(a.id)+'"><div class="lr"><h3>Username</h3><label class="fld"><input name="username" value="'+esc(a.username)+'" required maxlength="20"></label></div><div class="lr"><h3>Role</h3><select name="role" '+(a.id===user.id?'disabled':'')+'>'+roleOptions(a.role)+'</select></div><div class="lr"><h3>Account enabled</h3><input type="checkbox" name="enabled" '+(a.enabled?'checked':'')+' '+(a.id===user.id?'disabled':'')+'></div><div class="lr"><h3>Approved</h3><input type="checkbox" name="approved" '+(a.approved?'checked':'')+' '+(a.id===user.id?'disabled':'')+'></div><div class="lr"><h3>Reset password</h3><label class="fld"><input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" placeholder="Leave unchanged"></label></div><div class="lr"><button class="btn k s" type="submit">Save account</button><span class="msg" data-row-msg hidden></span></div></form></details>').join(''):'<div class="lr">No matching accounts.</div>'}
 function paintPending(){
  const list=$r('[data-pending-list]');
  const pending=data.accounts.filter(account=>account.approved===false&&account.status!=='rejected');
  $r('[data-pending-summary]').textContent='('+pending.length+')';
  list.innerHTML=pending.length?pending.map(account=>
    '<div class="lr native-pending-request" data-pending-id="'+esc(account.id)+'">'+
      '<div><strong>'+esc(account.username)+'</strong><small>Waiting for approval</small></div>'+
      '<div class="native-pending-actions">'+
        '<button type="button" class="btn k s" data-review="approve" data-account-id="'+esc(account.id)+'" aria-label="Approve '+esc(account.username)+'">Approve</button>'+
        '<button type="button" class="btn s" data-review="reject" data-account-id="'+esc(account.id)+'" aria-label="Reject '+esc(account.username)+'">Reject</button>'+
      '</div>'+
    '</div>').join(''):'<p class="native-admin-note">No account requests waiting for review.</p>';
 }
 async function loadAnnouncements(){
  try{
   const {announcements=[]}=await api('/api/admin/announcements');
   $r('[data-announce-list]').innerHTML=announcements.length?announcements.map(item=>'<article class="native-announce-item"><div><strong>'+esc(item.by||'Administration')+'</strong><small>'+esc(new Date(item.at).toLocaleString())+(item.pinnedAt?' · Pinned':'')+'</small><button class="btn s" type="button" data-remove-announcement="'+esc(item.id)+'" aria-label="Remove announcement">Remove</button></div><p>'+esc(item.message)+'</p></article>').join(''):'<p class="native-admin-note">No announcements published yet.</p>';
  }catch(error){$r('[data-announce-list]').textContent=error.message}
 }
 const announceForm=$r('[data-announce]');
 announceForm.elements.message.addEventListener('input',()=>{$r('[data-announce-length]').textContent=announceForm.elements.message.value.length});
 announceForm.onsubmit=async event=>{
  event.preventDefault();
  const button=$r('[data-publish]'),message=announceForm.elements.message.value.trim();
  if(!message)return;
  button.disabled=true;button.textContent='Publishing…';msg('[data-announce-msg]','');
  try{
   await api('/api/admin/announcements',{message,pin:announceForm.elements.pin.checked});
   announceForm.reset();$r('[data-announce-length]').textContent='0';
   msg('[data-announce-msg]','Announcement published to #announcements.');
   await loadAnnouncements();
  }catch(error){msg('[data-announce-msg]',error.message)}
  finally{button.disabled=false;button.textContent='Publish announcement'}
 };
 async function load(){data=await api('/api/admin/config');$r('[data-nvidia]').textContent=data.providers.nvidiaConfigured?'Configured':'Not set';$r('[data-tavily]').textContent=data.providers.tavilyConfigured?'Configured':'Not set';$r('[data-provider-form]').elements.model.value=data.providers.model;$r('[data-create]').elements.role.innerHTML=roleOptions('user');paintAccounts();paintPending()}
 $r('[data-provider-form]').onsubmit=async e=>{e.preventDefault();const f=e.target,p={model:f.elements.model.value.trim()};for(const k of ['nvidia','tavily'])if(f.elements[k].value.trim())p[k]=f.elements[k].value.trim();try{await api('/api/admin/config/providers',p);f.elements.nvidia.value=f.elements.tavily.value='';await load();msg('[data-provider-msg]','Saved.')}catch(err){msg('[data-provider-msg]',err.message)}};
 $r('[data-create]').onsubmit=async e=>{e.preventDefault();const f=e.target;try{await api('/api/admin/config/accounts',{username:f.elements.username.value,password:f.elements.password.value,role:f.elements.role.value});f.reset();await load();msg('[data-account-msg]','Account created.')}catch(err){msg('[data-account-msg]',err.message)}};
 root.addEventListener('submit',async e=>{const f=e.target;if(!f.matches('[data-edit]'))return;e.preventDefault();const id=f.dataset.edit,old=data.accounts.find(a=>a.id===id),p={username:f.elements.username.value};if(id!==user.id){if(f.elements.role.value!==old.role)p.role=f.elements.role.value;if(f.elements.enabled.checked!==old.enabled)p.enabled=f.elements.enabled.checked;if(f.elements.approved.checked!==old.approved)p.approved=f.elements.approved.checked}if(f.elements.password.value)p.password=f.elements.password.value;const m=$('[data-row-msg]',f);try{await api('/api/admin/config/accounts/'+encodeURIComponent(id),p);if(id===user.id&&p.password){location.replace('/');return}await load();msg('[data-account-msg]','Account updated.')}catch(err){m.textContent=err.message;m.hidden=false}});
 root.addEventListener('click',async e=>{
  const review=e.target.closest('[data-review][data-account-id]');
  if(review){
    const account=data.accounts.find(row=>row.id===review.dataset.accountId);
    if(!account||account.approved!==false||account.status==='rejected')return;
    if(review.dataset.review==='reject'&&!confirm('Reject '+account.username+'\u2019s account request?'))return;
    const row=review.closest('[data-pending-id]');
    const buttons=[...(row?.querySelectorAll('button')||[])];
    buttons.forEach(button=>button.disabled=true);
    msg('[data-pending-msg]','');
    try{
      const result=await api('/api/admin/accounts/'+encodeURIComponent(account.id)+'/'+review.dataset.review,{});
      await load();
      msg('[data-pending-msg]',result.username+' '+(result.status==='approved'?'approved.':'rejected.'));
    }catch(error){
      buttons.forEach(button=>button.disabled=false);
      msg('[data-pending-msg]',error.message);
    }
    return;
  }
  const t=e.target.closest('[data-test]'),c=e.target.closest('[data-clear]');if(e.target.closest('[data-refresh]'))load().catch(err=>msg('[data-account-msg]',err.message));if(t){t.disabled=true;msg('[data-provider-msg]','Testing…');try{const d=await api('/api/admin/config/test',{provider:t.dataset.test});msg('[data-provider-msg]',d.ok?'Connection successful.':'Connection failed'+(d.status?' (HTTP '+d.status+')':'.'))}catch(err){msg('[data-provider-msg]',err.message)}finally{t.disabled=false}}if(c&&confirm('Remove this saved provider key?')){try{await api('/api/admin/config/providers',{[c.dataset.clear]:''});await load();msg('[data-provider-msg]','Key removed.')}catch(err){msg('[data-provider-msg]',err.message)}}});
 void loadAnnouncements();
 $r('[data-announce-list]').addEventListener('click',async event=>{
  const button=event.target.closest('[data-remove-announcement]');
  if(!button||!confirm('Remove this announcement from everyone’s chat?'))return;
  button.disabled=true;
  try{
    await api('/api/admin/announcements/remove',{id:button.dataset.removeAnnouncement});
    msg('[data-announce-msg]','Announcement removed.');
    await loadAnnouncements();
  }catch(error){button.disabled=false;msg('[data-announce-msg]',error.message)}
 });
 $r('[data-filter]').oninput=paintAccounts;$r('[data-state]').onchange=paintAccounts;
 return ()=>load().catch(err=>msg('[data-account-msg]',err.message));
}
