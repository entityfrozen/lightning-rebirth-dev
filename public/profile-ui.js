const el=(tag,text,cls)=>{
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
};
const btn=(text,fn,cls='profile-button')=>{
 const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;
};
const banners=[['night','Midnight'],['aurora','Aurora'],['ember','Ember'],['ocean','Ocean']];
const accents=['#8298e8','#a78bfa','#ec8eaa','#f4ae72','#6bd9b4','#66c5ed','#b5bdce'];
const fallback={bio:'',accent:'#8298e8',banner:'night'};
export const profileFields={banners:banners.map(([id])=>id),maxBio:240};
export function profilePresentation(data){
 const p=data.profile;
 return {name:String(data.username||'Member'),visible:!!p,accent:p&&/^#[0-9a-f]{6}$/i.test(p.accent)?p.accent:fallback.accent,banner:p&&profileFields.banners.includes(p.banner)?p.banner:fallback.banner,bio:p?String(p.bio||''):'',online:!!p&&data.online===true};
}
export function createProfileCard(data,{actions=[],own=false}={}){
 const model=profilePresentation(data),card=el('article',null,'chroma-profile-card');
 card.dataset.banner=model.banner;card.style.setProperty('--pf-accent',model.accent);
 const cover=el('div',null,'pf-banner');
 cover.append(el('span','CHROMA','pf-banner-brand'));
 const header=el('div',null,'pf-identity'),avatar=el('div',null,'pf-avatar-wrap'),initials=el('span',model.name.slice(0,2).toUpperCase(),'pf-avatar');
 avatar.append(initials);
 if(model.visible){const dot=el('span',null,'pf-presence');dot.dataset.online=String(model.online);dot.title=model.online?'Online':'Offline or hidden';avatar.append(dot);}
 header.append(avatar);
 if(actions.length){const bar=el('div',null,'pf-top-actions');for(const action of actions)bar.append(btn(action.label,action.run,'profile-button'+(action.primary?' primary':'')+(action.danger?' danger':'')));header.append(bar);}
 const body=el('div',null,'pf-card-body'),name=el('h2',model.name,'pf-name'),handle=el('p','@'+model.name,'pf-handle');
 const status=el('span',model.online?'Online':model.visible?'Offline or hidden':'Private profile','pf-status');
 status.dataset.online=String(model.online);
 const identity=el('div',null,'pf-name-block');identity.append(name,handle,status);
 if(own)identity.append(el('span','YOUR PROFILE','pf-own-label'));
 body.append(identity);
 const panel=el('section',null,'pf-bio');
 panel.append(el('h3','ABOUT ME'),el('p',model.visible?(model.bio||'No bio yet.'):'This member keeps their profile private.',model.bio?'':'pf-muted'));
 body.append(panel);card.append(cover,header,body);return card;
}
function field(label,control,hint){
 const box=el('div',null,'pf-field'),name=el('label',label);
 const id='pf-'+Math.random().toString(36).slice(2);control.id=id;name.htmlFor=id;
 box.append(name);if(hint)box.append(el('p',hint,'pf-help'));box.append(control);return box;
}
function select(values,current){
 const s=el('select');for(const [value,label] of values){const o=el('option',label);o.value=value;s.append(o);}s.value=current;return s;
}
export async function mountProfileEditor(host,api,user){
 const root=el('section',null,'pf-editor'),head=el('header',null,'pf-editor-header'),notice=el('p','Loading profile…','pf-editor-notice');
 head.append(el('span','PERSONALIZATION','pf-eyebrow'),el('h1','My profile'),el('p','Make your profile yours. Changes appear wherever members open your card.'));
 notice.setAttribute('role','status');root.append(head,notice);host.append(root);
 let response;
 try{response=await api('/api/connections/profile');}catch(e){if(root.isConnected)notice.textContent=e.message;return;}
 if(!root.isConnected)return;
 const p=response.profile;if(!p){notice.textContent='Profile unavailable.';return;}
 notice.textContent='';
 const layout=el('div',null,'pf-editor-layout'),form=el('form',null,'pf-editor-form'),preview=el('aside',null,'pf-editor-preview'),previewCard=el('div');
 preview.append(el('span','LIVE PREVIEW','pf-eyebrow'),previewCard);
 const details=el('section',null,'pf-editor-section'),appearance=el('section',null,'pf-editor-section'),privacy=el('section',null,'pf-editor-section');
 details.append(el('h2','About you'));
 const bio=el('textarea');bio.maxLength=240;bio.rows=5;bio.value=p.bio;bio.placeholder='Tell people a little about yourself…';
 const bioField=field('About me',bio),count=el('span','','pf-count');bioField.append(count);details.append(bioField);
 appearance.append(el('h2','Profile appearance'));
 const color=el('input');color.type='color';color.value=p.accent;
 const swatches=el('div',null,'pf-swatches');
 for(const value of accents){const b=btn('',()=>{color.value=value;update();},'pf-swatch');b.style.setProperty('--swatch',value);b.dataset.color=value;b.setAttribute('aria-label','Accent '+value);swatches.append(b);}
 const colorField=field('Accent color',color,'Applied to your avatar and profile details.');colorField.append(swatches);appearance.append(colorField);
 const bannerGrid=el('div',null,'pf-banner-options');bannerGrid.setAttribute('role','group');bannerGrid.setAttribute('aria-label','Profile banner');
 let banner=p.banner;
 for(const [id,label] of banners){const b=btn(label,()=>{banner=id;update();},'pf-banner-option');b.dataset.banner=id;bannerGrid.append(b);}
 appearance.append(el('h3','Banner'),bannerGrid);
 privacy.append(el('h2','Privacy & presence'));
 const visibility=select([['members','All members'],['friends','Friends only'],['private','Only me']],p.visibility);
 const dm=select([['friends','Friends only'],['nobody','Nobody']],p.dm_policy);
 privacy.append(field('Who can see my profile?',visibility,'Your username remains visible in conversations.'),field('Who can direct message me?',dm));
 const presence=el('input');presence.type='checkbox';presence.checked=!!p.presence;
 const presenceLabel=el('label',null,'pf-toggle');presenceLabel.append(el('span','Show when I’m online'),presence);privacy.append(presenceLabel);
 const footer=el('div',null,'pf-save-bar'),save=el('button','Save changes','profile-button primary'),reset=btn('Reset changes',()=>restore(saved));
 save.type='submit';const saveText=el('span','All changes saved','pf-save-text');footer.append(saveText,reset,save);
 form.append(details,appearance,privacy,footer);layout.append(form,preview);root.append(layout);
 const values=()=>({bio:bio.value,accent:color.value,banner,visibility:visibility.value,dm_policy:dm.value,presence:presence.checked});
 let saved={...values()},busy=false;
 function dirty(){return JSON.stringify(values())!==JSON.stringify(saved);}
 function update(){
  count.textContent=bio.value.length+' / 240';const value=values();
  previewCard.replaceChildren(createProfileCard({username:response.username||user.username,profile:value,online:value.presence&&response.online},{own:true}));
  for(const b of swatches.children)b.setAttribute('aria-pressed',String(b.dataset.color===value.accent));
  for(const b of bannerGrid.children)b.setAttribute('aria-pressed',String(b.dataset.banner===banner));
  save.disabled=busy||!dirty();reset.disabled=busy||!dirty();saveText.textContent=busy?'Saving…':dirty()?'Unsaved changes':'All changes saved';
 }
 function restore(value){bio.value=value.bio;color.value=value.accent;banner=value.banner;visibility.value=value.visibility;dm.value=value.dm_policy;presence.checked=value.presence;update();}
 form.addEventListener('input',update);form.addEventListener('change',update);
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||!dirty())return;const payload=values();busy=true;notice.textContent='';update();
  try{await api('/api/connections/profile',payload);saved={...payload,bio:payload.bio.trim()};if(JSON.stringify(values())===JSON.stringify(payload))bio.value=saved.bio;notice.textContent='Profile updated.';}
  catch(error){notice.textContent=error.message;}finally{busy=false;update();}
 };
 update();
}
export function openMemberProfile(host,api,user,username,{onMessage,onEdit,onChange}={}){
 if(!host.isConnected)return;
 host.querySelector('.pf-dialog')?.remove();
 const dialog=el('dialog',null,'pf-dialog'),body=el('div',null,'pf-dialog-body'),notice=el('p','Loading profile…','pf-dialog-notice');
 const close=btn('×',()=>dialog.close(),'pf-close');close.setAttribute('aria-label','Close profile');
 dialog.setAttribute('aria-label','Member profile');notice.setAttribute('role','status');
 dialog.append(close,body,notice);host.append(dialog);dialog.showModal();
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 let busy=false;
 async function perform(fn){
  if(busy||!dialog.isConnected)return;busy=true;notice.textContent='';
  for(const b of body.querySelectorAll('button'))b.disabled=true;
  try{await fn();}catch(e){if(dialog.isConnected)notice.textContent=e.message;}
  finally{busy=false;if(dialog.isConnected)for(const b of body.querySelectorAll('button'))b.disabled=false;}
 }
 async function change(path,action){
  await api('/api/connections/'+path,{username,action});if(onChange)await onChange();
  if(path==='block'){dialog.close();return;}await load();
 }
 async function load(){
  const data=await api('/api/connections/profile?name='+encodeURIComponent(username));
  if(!dialog.isConnected)return;
  const actions=[];
  if(data.self){if(onEdit)actions.push({label:'Edit profile',primary:true,run:()=>{dialog.close();onEdit();}});}
  else{
   if(data.relationship==='friend'){
    if(onMessage)actions.push({label:'Message',primary:true,run:()=>perform(async()=>{const t=await api('/api/connections/threads',{members:[data.username]});dialog.close();onMessage(t.thread);})});
    actions.push({label:'Remove friend',run:()=>{if(confirm('Remove '+data.username+' from friends?'))perform(()=>change('friend','remove'));}});
   }else if(data.relationship==='incoming'){
    actions.push({label:'Accept request',primary:true,run:()=>perform(()=>change('friend','accept'))},{label:'Decline',run:()=>perform(()=>change('friend','remove'))});
   }else if(data.relationship==='outgoing'){
    actions.push({label:'Cancel request',run:()=>perform(()=>change('friend','remove'))});
   }else actions.push({label:'Add friend',primary:true,run:()=>perform(()=>change('friend','request'))});
   actions.push({label:'Block',danger:true,run:()=>{if(confirm('Block '+data.username+'?'))perform(()=>change('block','add'));}});
  }
  body.replaceChildren(createProfileCard(data,{actions,own:data.self}));notice.textContent='';
 }
 load().catch(e=>{if(dialog.isConnected){notice.textContent=e.message;body.replaceChildren();}});
 return dialog;
}
