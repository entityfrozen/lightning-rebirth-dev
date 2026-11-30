import {mountAI,mountChat} from './social.js';
import {createPrivacyCover,readPrivacy,savePrivacy} from './privacy.js';
import {mountBrowser,newNavigation,moveNavigation,pushNavigation,parseAddress as toURL} from './browser.js';
const socialStyle=document.createElement('link');socialStyle.rel='stylesheet';socialStyle.href='/assets/social.css';document.head.append(socialStyle);
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const actions=$('#sidebar-tabs'),stage=$('#scene'),center=$('.center-content'),overlay=$('#page-overlay'),address=$('#url-input');
const iconMap=new Map($$('[data-tab-icon]').map(el=>[el.dataset.scene,$('svg',el)?.cloneNode(true)]));
const homeIcon=$('svg',$('[data-tab-id="home"]')).cloneNode(true);
const indicator=$('.sidebar-tab-indicator');
const tabs=[{id:'home',scene:'home',label:'Home'}];
let current=tabs[0],user=null,history=[current.id],historyIndex=0;
let lastWebTab=null;
const browserLayer=make('div',null,'chroma-browser-layer');
browserLayer.hidden=true;overlay.append(browserLayer);
const liveViews=new Map();
function removeView(tab){const view=liveViews.get(tab.id);if(view){view.element.remove();liveViews.delete(tab.id);}}
function showWebTab(tab,reload=false){
 for(const view of liveViews.values())view.element.hidden=true;
 let view=liveViews.get(tab.id);
 if(view&&(reload||view.url!==tab.url)){removeView(tab);view=null;}
 if(!view){const element=make('div',null,'chroma-browser-tab');browserLayer.append(element);mountBrowser(element,tab);view={element,url:tab.url};}
 liveViews.delete(tab.id);liveViews.set(tab.id,view);view.element.hidden=false;
 while(liveViews.size>4){const oldest=liveViews.keys().next().value;liveViews.get(oldest).element.remove();liveViews.delete(oldest);}
}
const privacyCover=createPrivacyCover($('#root'));
let privacyEnabled=false;
function applyGallery(gallery){privacyCover.setImage(gallery.images.find(x=>x.id===gallery.selected)?.url||null);}
async function refreshGallery(){try{applyGallery(await api('/api/privacy/gallery'));}catch{privacyCover.setImage(null);}}
const scenes={roblox:'Roblox',ai:'AI',chat:'Chat',settings:'Settings',account:'Account'};
const themeKey=()=>`chroma.theme.${user?.id||'guest'}`;
function theme(name){const selected=['dark','glassmorphic','frosted-glass'].includes(name)?name:'dark';document.body.dataset.theme=selected;return selected;}
async function api(path,data){const response=await fetch(path,{credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const result=await response.json();if(!response.ok)throw Error(result.error||'Request failed');return result;}
function status(element,text,error=false){element.textContent=text;element.classList.toggle('error',error);}
function link(url,label){const a=make('a',label,'chroma-link');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}

function paintTabs(){
 for(const el of $$('[data-tab-id]',actions))el.remove();
 for(const tab of tabs){const button=make('button',null,'sidebar-tab'+(tab===current?' active':''));button.type='button';button.dataset.tabId=tab.id;button.title=tab.label;const icon=(tab.scene==='home'?homeIcon:iconMap.get(tab.scene)||homeIcon).cloneNode(true);icon.classList.add('tab-icon');button.append(icon,make('span',tab.label,'sidebar-tab-label'));if(tab.id!=='home'){const close=make('span','×','sidebar-tab-close');close.setAttribute('role','button');close.setAttribute('aria-label','Close '+tab.label);button.append(close);}actions.append(button);}
 const active=$('.sidebar-tab.active',actions);if(active){indicator.style.transform=`translateY(${active.offsetTop}px)`;indicator.style.height=active.offsetHeight+'px';}
}
function navigate(tab,record=true){current=tab;if(record){history.splice(historyIndex+1);if(history.at(-1)!==tab.id)history.push(tab.id);historyIndex=history.length-1;}paintTabs();render();}
function openScene(scene){const found=tabs.find(t=>t.scene===scene);if(found)return navigate(found);const tab={id:crypto.randomUUID(),scene,label:scenes[scene]||'New tab'};tabs.push(tab);navigate(tab);}
function newTab(){const tab={id:crypto.randomUUID(),scene:'home',label:'New tab'};tabs.push(tab);navigate(tab);address.focus();}
function openAddress(value){const url=toURL(value);if(!url)return;if(current.scene==='web'){pushNavigation(current.navigation,url);current.url=url;current.label=new URL(url).hostname;paintTabs();render();return;}if(current.scene==='home'&&current.id!=='home'){Object.assign(current,{scene:'web',url,label:new URL(url).hostname,navigation:newNavigation(url)});paintTabs();render();return;}const tab={id:crypto.randomUUID(),scene:'web',label:new URL(url).hostname,url,navigation:newNavigation(url)};tabs.push(tab);navigate(tab);}
function closeTab(tab){if(tab.id==='home')return;removeView(tab);if(lastWebTab===tab)lastWebTab=null;const index=tabs.indexOf(tab);tabs.splice(index,1);history=history.filter(id=>id!==tab.id);historyIndex=Math.max(0,history.length-1);if(current===tab)navigate(tabs[Math.max(0,index-1)]);else paintTabs();}
function empty(title,description){const box=make('section',null,'empty-scene');box.append(make('h1',title),make('p',description));stage.append(box);return box;}
function render(){const home=current.scene==='home',web=current.scene==='web';stage.hidden=web;browserLayer.hidden=!web;center.classList.toggle('hidden',!home);overlay.classList.toggle('open',!home);stage.replaceChildren();address.value=home?'':current.url||`chroma://${current.scene}`;$('#nav-back-btn').disabled=historyIndex<=0;$('#nav-forward-btn').disabled=historyIndex>=history.length-1;
 if(home)return;
 if(current.scene==='settings')return renderSettings();
 if(current.scene==='account')return renderAccount();
 if(current.scene==='ai')return mountAI(stage,api,user);
 if(current.scene==='chat')return mountChat(stage,api,user);
 if(current.scene==='web'){
  const tab=current;tab.navigation??=newNavigation(tab.url);
  tab.openApproved=url=>{if(current===tab)openAddress(url);};
  $('#nav-back-btn').disabled=tab.navigation.index===0;
  $('#nav-forward-btn').disabled=tab.navigation.index===tab.navigation.entries.length-1;
  lastWebTab=tab;showWebTab(tab);return;
 }
 empty(current.label,`${current.label} is ready for its new implementation. No legacy app code is loaded.`);
}
function settingRow(title,description,control){const row=make('div',null,'settings-row');const copy=make('div',null,'settings-row-text');copy.append(make('div',title,'settings-row-title'),make('div',description,'settings-row-subtext'));const wrap=make('div',null,'settings-row-control');wrap.append(control);row.append(copy,wrap);return row;}
function renderBrowserSettings(content){
 content.append(make('h2','Browser','settings-section-name'));
 const group=make('div',null,'settings-group');
 group.append(settingRow('Web engine','Scramjet first, direct viewing and official video embeds where supported.',make('span','Scramjet 2.1.0','browser-engine-label')));
 content.append(group);
 const previous=lastWebTab&&tabs.includes(lastWebTab)?lastWebTab:null;
 if(previous){const resume=make('button','Return to browser','chroma-action secondary');resume.type='button';resume.onclick=()=>navigate(previous);content.append(resume);}
}
function mountGallery(content){
 const area=make('section',null,'privacy-gallery');area.append(make('h3','Privacy artwork'));
 const message=make('p','Loading saved images…','browser-setting-message');message.setAttribute('role','status');
 const grid=make('div',null,'privacy-gallery-grid');area.append(grid,message);content.append(area);
 const upload=make('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';upload.setAttribute('aria-label','Upload privacy artwork');
 const clear=make('button','Use default screen','chroma-action secondary');clear.type='button';area.append(upload,clear);
 let busy=false;
 function draw(gallery){
  applyGallery(gallery);grid.replaceChildren();
  clear.disabled=busy||!gallery.selected;
  for(const image of gallery.images){
   const card=make('div',null,'privacy-gallery-card'),thumb=make('img');thumb.src=image.url;thumb.alt='';thumb.loading='lazy';
   const label=make('span',image.name),use=make('button',image.id===gallery.selected?'Selected':'Select','chroma-action secondary'),remove=make('button','Remove','chroma-action secondary');
   use.type=remove.type='button';use.disabled=busy||image.id===gallery.selected;remove.disabled=busy;
   use.onclick=()=>mutate({action:'select',id:image.id});remove.onclick=()=>mutate({action:'remove',id:image.id});
   card.append(thumb,label,use,remove);grid.append(card);
  }
 }
 async function mutate(input){
  if(busy)return;busy=true;upload.disabled=clear.disabled=true;for(const button of grid.querySelectorAll('button'))button.disabled=true;
  try{const result=await api('/api/admin/privacy/gallery',input);busy=false;draw(result);message.textContent='Saved for all signed-in users.';}
  catch(e){message.textContent=e.message;busy=false;try{draw(await api('/api/privacy/gallery'));}catch{}}
  finally{busy=false;upload.disabled=false;upload.value='';}
 }
 clear.onclick=()=>mutate({action:'select',id:null});
 upload.onchange=()=>{
  const file=upload.files?.[0];if(!file)return;
  if(file.size>512*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){message.textContent='Choose a PNG, JPEG or WebP under 512 KB.';upload.value='';return;}
  const reader=new FileReader();reader.onload=()=>mutate({action:'add',name:file.name,data:reader.result});reader.onerror=()=>{message.textContent='Could not read image.';};reader.readAsDataURL(file);
 };
 api('/api/privacy/gallery').then(gallery=>{if(!area.isConnected)return;draw(gallery);message.textContent='Up to six images. The selected artwork appears on the branded privacy screen.';}).catch(e=>{message.textContent=e.message;});
}
function renderPrivacySettings(content){
 content.append(make('h2','Privacy','settings-section-name'));
 const group=make('div',null,'settings-group'),toggle=make('input');
 toggle.type='checkbox';toggle.checked=privacyEnabled;toggle.setAttribute('aria-label','Automatic privacy screen');
 const message=make('p',null,'browser-setting-message');message.setAttribute('role','status');
 toggle.onchange=()=>{privacyEnabled=toggle.checked;privacyCover.setEnabled(privacyEnabled);const saved=savePrivacy(localStorage,user.id,privacyEnabled);message.textContent=saved?'Preference saved on this device.':'Preference applies this session only.';};
 group.append(settingRow('Privacy screen','Cover Chroma when the window loses focus. Automatically restore on return.',toggle),message);content.append(group);if(user.role==='admin')mountGallery(content);
}
function renderSettings(){const shell=make('div',null,'settings-shell'),side=make('aside',null,'settings-sidebar'),nav=make('nav',null,'settings-nav');side.append(make('h2','Settings','settings-sidebar-heading'),nav);const main=make('div',null,'settings-main'),content=make('div',null,'settings-content');main.append(content);shell.append(side,main);stage.append(shell);const sections=['Appearance','Browser','Privacy','AI','Account'];for(const name of sections){const b=make('button',name,'settings-nav-item');b.type='button';b.onclick=()=>{for(const el of nav.children)el.classList.toggle('active',el===b);content.replaceChildren();if(name==='Browser'){renderBrowserSettings(content);return;}if(name==='Privacy'){renderPrivacySettings(content);return;}if(name==='AI'){content.append(make('h2','AI','settings-section-name'));const info=make('p','Checking providers…');content.append(info);api('/api/ai/status').then(x=>{info.textContent='NVIDIA: '+(x.ai?'Connected':'Not configured')+' · Tavily: '+(x.search?'Connected':'Not configured')+' · Model: '+x.model;}).catch(e=>{info.textContent=e.message;});return;}if(name==='Account'){const go=make('button','Manage account','chroma-action');go.onclick=()=>openScene('account');content.append(make('h2','Account','settings-section-name'),settingRow('Signed in as',user.username,go));return;}content.append(make('h2','Appearance','settings-section-name'));const group=make('div',null,'settings-group');const select=make('select');for(const [id,label] of [['dark','Dark'],['glassmorphic','Glassmorphic'],['frosted-glass','Frosted Glass']]){const option=make('option',label);option.value=id;select.append(option);}select.value=theme(localStorage.getItem(themeKey()));select.onchange=()=>localStorage.setItem(themeKey(),theme(select.value));group.append(settingRow('Theme','Dark is the original Achroma appearance.',select));const motion=make('input');motion.type='checkbox';motion.checked=localStorage.getItem('chroma.motion')!=='off';motion.onchange=()=>{localStorage.setItem('chroma.motion',motion.checked?'on':'off');updateMotion();};group.append(settingRow('Animated background','Play the original background video.',motion));content.append(group);};nav.append(b);}nav.firstChild.click();}
async function renderAccount(){const box=empty(user.username,'Account · '+user.role);const logout=make('button','Sign out','chroma-action');logout.onclick=async()=>{logout.disabled=true;try{await api('/api/logout',{});location.reload();}catch(e){logout.disabled=false;box.append(make('p',e.message));}};box.append(logout);if(!['admin','account_manager'].includes(user.role))return;const pending=make('div');pending.append(make('h2','Pending accounts'));box.append(pending);const list=make('div');pending.append(list);async function refresh(){list.replaceChildren(make('p','Loading…'));try{const result=await api('/api/admin/accounts/pending');list.replaceChildren();if(!result.accounts.length)list.append(make('p','No pending requests.'));for(const account of result.accounts){const row=make('div',null,'account-row');row.append(make('span',account.username));for(const action of ['approve','reject']){const b=make('button',action==='approve'?'Approve':'Reject','chroma-action '+(action==='reject'?'secondary':''));b.onclick=async()=>{for(const b of $$('button',row))b.disabled=true;try{await api('/api/admin/accounts/decision',{id:account.id,action});await refresh();}catch(e){row.append(make('p',e.message));for(const b of $$('button',row))b.disabled=false;}};row.append(b);}list.append(row);}}catch(e){list.replaceChildren(make('p',e.message));}}await refresh();if(user.role!=='admin')return;
 const manager=make('section');manager.append(make('h2','Manage accounts'));box.append(manager);const tools=make('div',null,'account-manager-tools'),search=make('input',null,'chroma-field'),filter=make('select',null,'chroma-field'),records=make('div',null,'account-manager-list');search.placeholder='Find an account';search.setAttribute('aria-label','Find an account');filter.setAttribute('aria-label','Filter accounts by role');tools.append(search,filter);manager.append(tools,records);const applyFilter=()=>{for(const row of records.children)row.hidden=!(row.dataset.name.includes(search.value.trim().toLowerCase())&&(!filter.value||row.dataset.role===filter.value));};search.oninput=filter.onchange=applyFilter;
 try{const data=await api('/api/admin/accounts');for(const id of ['',...data.roles]){const opt=make('option',id?id.replaceAll('_',' '):'All roles');opt.value=id;filter.append(opt);}for(const account of data.accounts){const details=make('details');details.className='account-row';details.dataset.name=account.username.toLowerCase();details.dataset.role=account.role;details.append(make('summary',account.username+' · '+account.role));const form=make('form',null,'chroma-form');const name=make('input',null,'chroma-field');name.value=account.username;name.setAttribute('aria-label','Username');name.required=true;const role=make('select',null,'chroma-field');for(const id of data.roles){const opt=make('option',id.replaceAll('_',' '));opt.value=id;role.append(opt);}role.value=account.role;const enabled=make('input');enabled.type='checkbox';enabled.checked=account.enabled;const label=make('label','Account enabled ');label.append(enabled);const password=make('input',null,'chroma-field');password.type='password';password.placeholder='New password (optional)';password.autocomplete='new-password';const save=make('button','Save account','chroma-action');save.type='submit';const msg=make('p','');form.append(name,role,label,password,save,msg);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const payload={id:account.id,username:name.value,enabled:enabled.checked};if(role.value!==account.role)payload.role=role.value;if(password.value)payload.password=password.value;await api('/api/admin/accounts/update',payload);password.value='';msg.textContent='Saved.';}catch(e){msg.textContent=e.message;}finally{save.disabled=false;}};details.append(form);records.append(details);}}catch(e){manager.append(make('p',e.message));}
}
function updateMotion(){const video=$('#bg-video');if(localStorage.getItem('chroma.motion')==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden)video.pause();else video.play().catch(()=>{});}
function authScreen(){
 const cover=make('div',null,'auth-cover chroma-auth');
 const card=make('section',null,'auth-panel');
 const mark=make('div','Chroma','auth-brand');
 const title=make('h1','Sign in','auth-title');
 title.id='auth-title';card.setAttribute('aria-labelledby',title.id);
 const form=make('form',null,'auth-form');
 const name=make('input',null,'auth-input');
 name.id='auth-username';name.name='username';name.autocomplete='username';
 name.required=true;name.maxLength=20;name.spellcheck=false;name.autocapitalize='none';
 const pass=make('input',null,'auth-input');
 pass.id='auth-password';pass.name='password';pass.type='password';
 pass.autocomplete='current-password';pass.required=true;pass.maxLength=128;
 const field=(label,input)=>{
  const wrap=make('div',null,'auth-field');
  const caption=make('label',label);caption.htmlFor=input.id;
  wrap.append(caption,input);return wrap;
 };
 const msg=make('div',null,'auth-feedback');msg.setAttribute('role','status');msg.hidden=true;
 const submit=make('button','Sign in','auth-submit');submit.type='submit';
 const footer=make('div',null,'auth-footer');
 const prompt=make('span','No account?');
 const toggle=make('button','Request access','auth-switch');toggle.type='button';
 footer.append(prompt,toggle);
 let registering=false;
 function feedback(message='',error=false){
  status(msg,message,error);msg.hidden=!message;
 }
 function setMode(request){
  registering=request;
  title.textContent=request?'Request access':'Sign in';
  submit.textContent=request?'Send request':'Sign in';
  prompt.textContent=request?'Already have an account?':'No account?';
  toggle.textContent=request?'Sign in':'Request access';
  pass.autocomplete=request?'new-password':'current-password';
  pass.minLength=request?8:0;
  name.minLength=request?3:0;
  pass.value='';
  feedback();
 }
 toggle.onclick=()=>{setMode(!registering);name.focus();};
 form.onsubmit=async event=>{
  event.preventDefault();
  const request=registering;
  submit.disabled=toggle.disabled=true;name.disabled=pass.disabled=true;
  submit.textContent=request?'Sending…':'Signing in…';feedback();
  try{
   const data=await api(request?'/api/register':'/api/login',{username:name.value.trim(),password:pass.value});
   pass.value='';
   if(request){
    setMode(false);feedback('Request sent. Pending approval.');
   }else if(data.user){cover.remove();start(data.user);}
   else feedback('Unable to sign in.',true);
  }catch(error){feedback(error.message,true);}
  finally{
   submit.disabled=toggle.disabled=name.disabled=pass.disabled=false;
   submit.textContent=registering?'Send request':'Sign in';
  }
 };
 form.append(field('Username',name),field('Password',pass),msg,submit);
 card.append(mark,title,form,footer);cover.append(card);document.body.append(cover);
 $('#root').inert=true;
}
function start(account){user=account;lastWebTab=null;$('#root').inert=false;privacyEnabled=readPrivacy(localStorage,user.id);privacyCover.setEnabled(privacyEnabled);refreshGallery();theme(localStorage.getItem(themeKey()));$('.cloud-sync-name').textContent=user.username;paintTabs();render();updateMotion();}
const shortcutRoot=$('#sidebar-shortcuts'),shortcutModal=$('#shortcut-modal'),shortcutForm=$('#shortcut-form');
const storedShortcuts=()=>{try{return JSON.parse(localStorage.getItem('chroma.shortcuts')||'[]').filter(x=>typeof x==='string'&&toURL(x)===x).slice(0,12);}catch{return [];}};
function customShortcuts(){for(const el of $$('[data-custom-shortcut]',shortcutRoot))el.remove();for(const url of storedShortcuts()){const b=make('button',new URL(url).hostname.slice(0,8),'sidebar-shortcut');b.dataset.customShortcut=url;b.type='button';b.title=url;b.onclick=()=>openAddress(url);shortcutRoot.insertBefore(b,$('#add-shortcut-btn'));}}
shortcutRoot.addEventListener('click',e=>{const remove=e.target.closest('[data-remove-default]');if(remove){e.stopPropagation();const button=remove.closest('[data-default-shortcut]');const removed=JSON.parse(localStorage.getItem('chroma.removed')||'[]');localStorage.setItem('chroma.removed',JSON.stringify([...new Set([...removed,button.dataset.defaultShortcut])]));button.hidden=true;return;}const item=e.target.closest('[data-shortcut-url]');if(item)openAddress(item.dataset.shortcutUrl);});
$('#add-shortcut-btn').onclick=()=>{shortcutModal.hidden=false;$('#shortcut-modal-error').hidden=true;$('#shortcut-restore-defaults').hidden=false;$('#shortcut-url-input').focus();};
shortcutForm.onsubmit=e=>{e.preventDefault();const url=toURL($('#shortcut-url-input').value);if(!url){$('#shortcut-modal-error').textContent='Enter a valid web address.';$('#shortcut-modal-error').hidden=false;return;}localStorage.setItem('chroma.shortcuts',JSON.stringify([...new Set([...storedShortcuts(),url])].slice(0,12)));customShortcuts();shortcutForm.reset();shortcutModal.hidden=true;};
$('#shortcut-restore-defaults').onclick=()=>{localStorage.removeItem('chroma.removed');for(const el of $$('[data-default-shortcut]'))el.hidden=false;};shortcutModal.onclick=e=>{if(e.target===shortcutModal)shortcutModal.hidden=true;};
try{const removed=JSON.parse(localStorage.getItem('chroma.removed')||'[]');for(const el of $$('[data-default-shortcut]'))el.hidden=removed.includes(el.dataset.defaultShortcut);}catch{}customShortcuts();
actions.addEventListener('click',e=>{const b=e.target.closest('[data-tab-id]');if(!b)return;const tab=tabs.find(t=>t.id===b.dataset.tabId);if(!tab)return;if(e.target.closest('.sidebar-tab-close'))closeTab(tab);else navigate(tab);});
for(const b of $$('[data-scene]'))b.onclick=()=>openScene(b.dataset.scene);
$('#new-tab-btn').onclick=newTab;$('#cloud-sync-btn').onclick=()=>openScene('account');
for(const input of [address,$('.search input')])input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();openAddress(input.value);}});
$('#nav-back-btn').onclick=()=>{if(current.scene==='web'){const url=moveNavigation(current.navigation,-1);if(url){current.url=url;current.label=new URL(url).hostname;paintTabs();render();}return;}if(historyIndex>0){historyIndex--;const tab=tabs.find(t=>t.id===history[historyIndex]);if(tab)navigate(tab,false);}};$('#nav-forward-btn').onclick=()=>{if(current.scene==='web'){const url=moveNavigation(current.navigation,1);if(url){current.url=url;current.label=new URL(url).hostname;paintTabs();render();}return;}if(historyIndex<history.length-1){historyIndex++;const tab=tabs.find(t=>t.id===history[historyIndex]);if(tab)navigate(tab,false);}};$('#nav-reload-btn').onclick=()=>{if(current.scene==='web')showWebTab(current,true);else render();};
$('#sidebar-toggle-btn').onclick=()=>{if(matchMedia('(max-width:760px)').matches)document.body.classList.toggle('drawer-nav-open');else{const collapsed=document.body.classList.toggle('sidebar-collapsed');document.body.style.setProperty('--sidebar-w',collapsed?'64px':'240px');document.body.style.setProperty('--rail-w',collapsed?'64px':'240px');}$('#sidebar-toggle-btn').setAttribute('aria-expanded',String(!document.body.classList.contains('sidebar-collapsed')));};
$('#sidebar-nav-collapse-btn').onclick=()=>{const collapsed=$('#sidebar-nav-section').classList.toggle('collapsed');$('#sidebar-nav-collapse-label').textContent=collapsed?'Expand':'Collapse';$('#sidebar-nav-collapse-btn').setAttribute('aria-expanded',String(!collapsed));};
$('#focus-btn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
document.addEventListener('keydown',e=>{if(e.key==='Escape')shortcutModal.hidden=true;if(!user)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='l'){e.preventDefault();address.focus();address.select();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='t'){e.preventDefault();newTab();}});document.addEventListener('visibilitychange',updateMotion);
$('#root').inert=true;theme('dark');updateMotion();api('/api/me').then(data=>data.user?start(data.user):authScreen()).catch(()=>authScreen());
