import {mountMessagePrivacy,multiplayerGames} from './member-ui.js';
import {brandAI} from './ai-brand.js';
import {accountDefaults,normalizeAccountPreferences,normalizeWorkspace,normalizeDrafts} from './account-state.js';
import {createAccountSync} from './account-sync.js';
import {mountSettings} from './settings.js';
import {applyTabAppearance} from './tab-appearance.js';
import {syncEmbeddedAppearance} from './embedded-tab.js';
import {isExternalEmbed} from './embed-context.js';
import {readPreferences,applyPreferences} from './preferences.js';
import {mountAdmin} from './admin.js';
import {mountApps} from './apps.js';
import {isOfficialRobloxLaunch,isRobloxPreview} from './roblox.js';
import {mountBrowser,parseAddress,pushAddress,stepAddress,browserEngine,isDirectBrowserLink} from './browser.js';
import {allowedAddress,opensNewTab} from './browser-policy.js';
import {mountConnections} from './connections.js';
import {mountChat} from './social.js';
import {mountAI} from './prism.js';
import {createPrivacyCover,readPrivacy,resolvePrivacy,resolveArtwork,resolveDefaultArtwork} from './privacy.js';
const socialStyle=document.createElement('link');socialStyle.rel='stylesheet';socialStyle.href='/assets/social.css';document.head.insertBefore(socialStyle,document.querySelector('link[href="/assets/community.css"]'));
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const actions=$('#sidebar-tabs'),stage=$('#scene'),center=$('.center-content'),overlay=$('#page-overlay');
const iconMap=new Map($$('[data-tab-icon]').map(el=>[el.dataset.scene,$('svg',el)?.cloneNode(true)]));
const homeIcon=$('svg',$('[data-tab-id="home"]')).cloneNode(true);
const indicator=$('.sidebar-tab-indicator');
const tabs=[{id:'home',scene:'home',label:'Home'}];
let current=tabs[0],user=null,history=[current.id],historyIndex=0;
const address=$('#browser-address'),addressInput=$('input',address),homeSearch=$('#home-search');
const browserViews=new Map();
const browserLayer=make('div',null,'chroma-scene');browserLayer.hidden=true;overlay.append(browserLayer);
function disposeBrowser(tab){const view=browserViews.get(tab.id);if(view){view.dispose();view.node.remove();browserViews.delete(tab.id);}}
function browserButtons(){const b=current.scene==='browser';$('#nav-back-btn').disabled=b?current.index<=0:historyIndex<=0;$('#nav-forward-btn').disabled=b?current.index>=current.entries.length-1:historyIndex>=history.length-1;}
function setBrowserAddress(){address.hidden=current.scene!=='browser';if(!address.hidden&&document.activeElement!==addressInput)addressInput.value=current.url;browserButtons();}
function browserLabel(tab){try{tab.label=new URL(tab.url).hostname.replace(/^www\\./,'');}catch{tab.label='Browser';}}
function openAddress(value){if(!user)return;const url=parseAddress(value,preferences.search);if(!url)return;let tab=current;if(tab.id==='home'||!['home','browser'].includes(tab.scene)){tab={id:crypto.randomUUID(),scene:'home',label:'New tab'};tabs.push(tab);}if(tab.scene!=='browser'){tab.scene='browser';tab.entries=[];tab.index=-1;}if(!isRobloxPreview(url))delete tab.robloxExperiment;pushAddress(tab,url);browserLabel(tab);disposeBrowser(tab);navigate(tab);addressInput.value=tab.url;homeSearch.reset();}
function openPopup(url,{robloxExperiment=false}={}){
 if(!ready||!user||!allowedAddress(url)||url.length>4000||tabs.length>=20)return;
 const tab={id:crypto.randomUUID(),scene:'browser',label:'Browser',entries:[],index:-1};
 pushAddress(tab,url);if(robloxExperiment&&isRobloxPreview(url))tab.robloxExperiment=true;browserLabel(tab);tabs.push(tab);navigate(tab);
}
function routeAppLink(e){
 if(e.defaultPrevented||(e.type==='auxclick'?e.button!==1:e.button!==0))return;
 const a=e.composedPath().find(node=>node?.matches?.('a[href]'));
 // Dedicated launcher links stay on Roblox's real origin, outside the proxy.
 if(isDirectBrowserLink(a))return;
 if(a?.dataset.robloxLaunch==='official'&&a.target==='_blank'&&isOfficialRobloxLaunch(a.href))return;
 if(!a||a.hasAttribute('download')||!opensNewTab(a.target,e)||!allowedAddress(a.href))return;
 e.preventDefault();openPopup(a.href,{robloxExperiment:a.dataset.robloxLaunch==='experimental'&&isRobloxPreview(a.href)});
}
document.addEventListener('click',routeAppLink);
document.addEventListener('auxclick',routeAppLink);
function showBrowser(tab){stage.hidden=true;browserLayer.hidden=false;for(const view of browserViews.values())view.node.hidden=true;let view=browserViews.get(tab.id);if(!view){const node=make('div',null,'browser-surface');browserLayer.append(node);const dispose=mountBrowser(node,tab,{api,account:user.id,engine:preferences.engine,onExperiment:()=>{if(!isRobloxPreview(tab.url))return;tab.robloxExperiment=true;disposeBrowser(tab);render();},onPopup:url=>openPopup(url,{robloxExperiment:tab.robloxExperiment===true&&isRobloxPreview(url)}),onNavigate:url=>{pushAddress(tab,url);browserLabel(tab);paintTabs();saveWorkspace();if(current===tab)setBrowserAddress();}});view={node,dispose};browserViews.set(tab.id,view);}view.node.hidden=false;}
function browserStep(delta){if(stepAddress(current,delta)){browserLabel(current);disposeBrowser(current);paintTabs();render();saveWorkspace();}}
homeSearch.onsubmit=e=>{e.preventDefault();openAddress($('input',homeSearch).value);};address.onsubmit=e=>{e.preventDefault();openAddress(addressInput.value);addressInput.blur();};
const privacyCover=createPrivacyCover($('#root'));
let privacyEnabled=false,privacyPolicyState={configured:false,enabled:true,shareGallery:false},privacyGallery={selected:null,images:[]},preferences={...accountDefaults},accountDrafts={},sync=null,ready=false;
const syncNotice=make('div',null,'account-sync-notice');syncNotice.hidden=true;syncNotice.setAttribute('role','status');document.body.append(syncNotice);
function syncStatus(state,error){syncNotice.hidden=state!=='error';if(state==='error'){syncNotice.replaceChildren(make('span','Account sync failed: '+error.message));const retry=make('button','Retry','chroma-action secondary');retry.onclick=()=>sync?.flush().catch(()=>{});syncNotice.append(retry);}}
function saveWorkspace(){if(ready)sync.enqueue('workspace',normalizeWorkspace({tabs,active:current.id}));}
function saveDraft(name,value){accountDrafts[name]=value;if(ready)sync.enqueue('drafts',{[name]:value});}
function applyAccount(next){preferences=normalizeAccountPreferences(next);applyPreferences(preferences);applyTabAppearance(preferences);syncEmbeddedAppearance(preferences);privacyEnabled=resolvePrivacy(preferences.privacyMode,privacyPolicyState);privacyCover.setEnabled(privacyEnabled);privacyCover.setImage(resolveArtwork(privacyGallery),resolveDefaultArtwork(privacyGallery));updateMotion();}

function applyGallery(gallery){privacyGallery=gallery;privacyPolicyState=gallery.policy||privacyPolicyState;if(!ready)return;privacyEnabled=resolvePrivacy(preferences.privacyMode,privacyPolicyState);privacyCover.setEnabled(privacyEnabled);privacyCover.setImage(resolveArtwork(gallery),resolveDefaultArtwork(gallery));}
async function refreshGallery(){try{applyGallery(await api('/api/privacy/gallery',undefined,8000));}catch{/* Retain the last known privacy policy and artwork when offline. */}}
const scenes={apps:'Apps',ai:'Prism',chat:'Chat',cloaker:'Cloaker',inbox:'Inbox',settings:'Settings',account:'Account',admin:'Admin'};
async function updatePreferences(next,immediate=true){const patch={};for(const [key,value] of Object.entries(next))if(value!==preferences[key])patch[key]=value;applyAccount({...preferences,...patch});try{if(!Object.keys(patch).length)return immediate?await sync.flush():true;return await sync.enqueue('preferences',patch,immediate);}catch{return false;}}
async function updatePersonalArtwork(payload){const result=await api('/api/privacy/personal',payload);applyGallery({...privacyGallery,personal:result.personal});return true;}
function updatePrivacy(mode){const value=typeof mode==='boolean'?(mode?'on':'off'):mode;return updatePreferences({privacyMode:value,privacy:value==='on'});}
function updateEngine(value){for(const tab of tabs)disposeBrowser(tab);return updatePreferences({engine:value});}
async function api(path,data,timeout){const payload=data===undefined?undefined:JSON.stringify(data);const response=await fetch(path,{credentials:'same-origin',...(timeout?{signal:AbortSignal.timeout(timeout)}:{}),headers:{...(isExternalEmbed()?{'X-Chroma-Embed':'1'}:{}),...(payload===undefined?{}:{'Content-Type':'application/json'})},...(payload===undefined?{}:{method:'POST',body:payload,keepalive:path==='/api/account/state'&&new TextEncoder().encode(payload).byteLength<60000})});const result=await response.json();if(!response.ok){const error=Error(result.error||'Request failed');error.status=response.status;throw error;}return result;}
function status(element,text,error=false){element.textContent=text;element.classList.toggle('error',error);}
function link(url,label){const a=make('a',label,'chroma-link');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}

let inboxPoll=false,inboxKnown=null,inboxTimer=null;
function paintInbox(count){const badge=$('#global-inbox-count');badge.hidden=!count;badge.textContent=count>99?'99+':String(count);const btn=$('[data-scene="inbox"]');btn.setAttribute('aria-label',count?'Inbox, '+count+' unread':'Inbox');}
function inboxToast(count,item){if(!preferences.chatNotifications||document.hidden||!document.hasFocus()||$('#root').inert||current.scene==='inbox')return;const root=$('#root');let toast=$('.chroma-inbox-toast',root);if(toast)toast.remove();toast=make('button',null,'chroma-inbox-toast');toast.type='button';toast.append(make('strong',item&&!item.broadcast?item.username+' mentioned you':count===1?'New notification':count+' new notifications'),make('span',item?String(item.text||'').slice(0,150):'Open inbox'));toast.onclick=()=>{toast.remove();openScene('inbox');};root.append(toast);setTimeout(()=>toast.remove(),6000);}
async function pollInbox(){if(!ready||inboxPoll||document.hidden)return;inboxPoll=true;try{const data=await api('/api/inbox');if(!ready)return;paintInbox(data.unread);const ids=new Set(data.items.map(item=>item.id));if(inboxKnown){const incoming=data.items.filter(item=>!item.isRead&&!inboxKnown.has(item.id));if(incoming.length)inboxToast(incoming.length,incoming[0]);}inboxKnown=ids;}catch{}finally{inboxPoll=false;}}
let connectionUnread=null,connectionPoll=false;
async function pollConnections(){if(!ready||connectionPoll||document.hidden)return;connectionPoll=true;try{const data=await api('/api/connections/summary');if(!ready)return;const count=data.unread+data.requests;if(connectionUnread!==null&&count>connectionUnread&&preferences.chatNotifications&&document.hasFocus()&&!$('#root').inert&&current.scene!=='connections'){const toast=make('button',null,'chroma-inbox-toast');toast.type='button';toast.append(make('strong','New social activity'),make('span','Open messages & friends'));toast.onclick=()=>{toast.remove();openScene('connections');};$('#root').append(toast);setTimeout(()=>toast.remove(),6000);}connectionUnread=count;}catch{}finally{connectionPoll=false;}}
let presenceAt=0;function heartbeatPresence(){if(!ready||document.hidden||$('#root').inert||Date.now()-presenceAt<30000)return;presenceAt=Date.now();api('/api/connections/presence',{}).catch(()=>{});}
function startInbox(){presenceAt=0;heartbeatPresence();clearInterval(inboxTimer);inboxKnown=null;connectionUnread=null;pollInbox();pollConnections();inboxTimer=setInterval(()=>{pollInbox();pollConnections();heartbeatPresence();},10000);}
function paintTabs(){
 for(const el of $$('[data-tab-id]',actions))el.remove();
 for(const tab of tabs){const button=make('button',null,'sidebar-tab'+(tab===current?' active':''));button.type='button';button.dataset.tabId=tab.id;button.title=tab.label;const icon=(tab.scene==='home'?homeIcon:iconMap.get(tab.scene)||homeIcon).cloneNode(true);icon.classList.add('tab-icon');const label=make('span',tab.label,'sidebar-tab-label');if(tab.scene==='ai')brandAI(label);button.append(icon,label);if(tab.id!=='home'){const close=make('span','×','sidebar-tab-close');close.setAttribute('role','button');close.setAttribute('aria-label','Close '+tab.label);button.append(close);}actions.append(button);}
 const active=$('.sidebar-tab.active',actions);if(active){indicator.style.transform=`translateY(${active.offsetTop}px)`;indicator.style.height=active.offsetHeight+'px';}
}
function navigate(tab,record=true){closeDrawer();current=tab;if(record){history.splice(historyIndex+1);if(history.at(-1)!==tab.id)history.push(tab.id);historyIndex=history.length-1;}paintTabs();render();saveWorkspace();}
function openScene(scene){if(scene==='admin'&&!['admin','moderator','community_manager','account_manager'].includes(user?.role))return;const found=tabs.find(t=>t.scene===scene);if(found)return navigate(found);const tab={id:crypto.randomUUID(),scene,label:scene==='connections'?'Messages':scenes[scene]||'New tab'};tabs.push(tab);navigate(tab);}
function openGameRoom(room){if(!room||!Object.hasOwn(multiplayerGames,room.kind)||! /^[a-f0-9]{24}$/.test(room.id))return;let tab=tabs.find(t=>t.scene==='apps'&&t.gameRoom?.id===room.id);if(!tab){tab={id:crypto.randomUUID(),scene:'apps',label:multiplayerGames[room.kind],gameRoom:{id:room.id,kind:room.kind}};tabs.push(tab);}navigate(tab);}
function newTab(){const tab={id:crypto.randomUUID(),scene:'home',label:'New tab'};tabs.push(tab);navigate(tab);}
function closeTab(tab){if(tab.id==='home')return;const index=tabs.indexOf(tab);disposeBrowser(tab);tabs.splice(index,1);history=history.filter(id=>id!==tab.id);historyIndex=Math.max(0,history.length-1);if(current===tab)navigate(tabs[Math.max(0,index-1)]);else {paintTabs();saveWorkspace();}}
function empty(title,description){const box=make('section',null,'empty-scene');box.append(make('h1',title),make('p',description));stage.append(box);return box;}
function render(){const home=current.scene==='home';center.classList.toggle('hidden',!home);overlay.classList.toggle('open',!home);stage.replaceChildren();stage.hidden=false;browserLayer.hidden=true;setBrowserAddress();
 if(current.scene==='browser')return showBrowser(current);
 if(home)return;
 if(current.scene==='settings'||current.scene==='cloaker')return mountSettings(stage,{cloaker:current.scene==='cloaker',user,api,getPreferences:()=>preferences,updatePreferences,getPrivacy:()=>privacyEnabled,getPrivacyPolicy:()=>privacyPolicyState,getGallery:()=>privacyGallery,refreshGallery,updatePersonalArtwork,updatePrivacy,getEngine:()=>preferences.engine,updateEngine,openScene});
 if(current.scene==='admin')return mountAdmin(stage,api,user,mountGallery,{refreshGallery,openScene});
 if(current.scene==='apps'){const tab=current;return mountApps(stage,{api,user,initial:tab.gameRoom,onRoom:room=>{tab.gameRoom=room;}});}
 if(current.scene==='account')return renderAccount();
 if(current.scene==='ai')return mountAI(stage,api,user,preferences,{drafts:accountDrafts,saveDraft,updatePreferences});
 if(current.scene==='connections')return mountConnections(stage,api,user,()=>openScene('chat'),{onGame:openGameRoom});
 if(current.scene==='chat'||current.scene==='inbox')return mountChat(stage,api,user,preferences,{drafts:accountDrafts,saveDraft,initial:current.scene==='inbox'?'inbox':null,onUnread:paintInbox,onGame:openGameRoom});
 empty(current.label,`${current.label} is ready for its new implementation. No legacy app code is loaded.`);
}
function mountGallery(content){
 const area=make('section',null,'privacy-gallery');area.append(make('h3','Privacy artwork'));
 const message=make('p','Loading saved images…','settings-status-message');message.setAttribute('role','status');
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
 api('/api/privacy/gallery').then(gallery=>{if(!area.isConnected)return;draw(gallery);message.textContent='Up to six images. The selected artwork fills the entire tab when the privacy screen activates.';}).catch(e=>{message.textContent=e.message;});
}
function renderAccount(){
 const box=empty(user.username,'Account · '+user.role.replaceAll('_',' '));mountMessagePrivacy(box,api);const actions=make('div',null,'member-account-actions');box.append(actions);
 const logout=make('button','Sign out','chroma-action');logout.onclick=async()=>{logout.disabled=true;try{await sync?.flush();await api('/api/logout',{});location.reload();}catch(e){logout.disabled=false;box.append(make('p',e.message));}};actions.append(logout);
 if(['admin','moderator','community_manager','account_manager'].includes(user.role)){const manage=make('button','Open admin panel','chroma-action secondary');manage.onclick=()=>openScene('admin');actions.append(manage);}
}
function updateMotion(){const video=$('#bg-video');if(!preferences.motion||preferences.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches||document.hidden)video.pause();else video.play().catch(()=>{});}
function authScreen(){
 ready=false;user=null;privacyCover.setEnabled(false);privacyCover.setLocked(true);syncNotice.hidden=true;if($('.auth-cover'))return;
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
    setMode(false);feedback(data.status==='approved'?'Test account created. Sign in now.':'Request sent. Pending approval.');
   }else if(data.user){cover.remove();await start(data.user);}
   else feedback('Unable to sign in.',true);
  }catch(error){feedback(error.message,true);}
  finally{
   submit.disabled=toggle.disabled=name.disabled=pass.disabled=false;
   submit.textContent=registering?'Send request':'Sign in';
  }
 };
 form.append(field('Username',name),field('Password',pass),msg,submit);
 card.append(mark,title,form,footer);if(location.hostname==='chroma-9gn.pages.dev')card.append(make('p','Chroma 1.2 testing — separate accounts. Use a new password and test data only.'));cover.append(card);document.body.append(cover);
 privacyCover.setLocked(true);
}
async function start(account){
 user=account;ready=false;privacyCover.setLocked(true);syncNotice.hidden=false;syncNotice.replaceChildren(make('span','Loading your account…'));
 try{
  let saved=await api('/api/account/state',undefined,12000);
  if(saved.preferences===null){
   let migrated={...accountDefaults};
   try{migrated={...readPreferences(window.localStorage,user.id),engine:browserEngine(user.id),privacyMode:readPrivacy(window.localStorage,user.id)?'on':'default'};}catch{/* Storage access can be blocked in a third-party iframe. */}
   const result=await api('/api/account/state',{slot:'preferences',value:migrated,initialize:true},12000);
   saved.preferences=result.value;
  }
  const workspace=normalizeWorkspace(saved.workspace);
  tabs.splice(0,tabs.length,...workspace.tabs);for(const tab of tabs)if(tab.scene==='ai')tab.label='Prism';current=tabs.find(t=>t.id===workspace.active)||tabs[0];history=[current.id];historyIndex=0;
  accountDrafts=normalizeDrafts(saved.drafts);sync=createAccountSync(api,syncStatus);
  $('#admin-nav').hidden=!['admin','moderator','community_manager','account_manager'].includes(user.role);
  applyAccount(saved.preferences);$('.cloud-sync-name').textContent=user.username;ready=true;paintTabs();
  try{render();}catch{current=tabs[0];history=[current.id];historyIndex=0;paintTabs();render();}
  syncNotice.hidden=true;privacyCover.setLocked(false);startInbox();refreshGallery();
 }catch(error){
  ready=false;privacyCover.setLocked(true);if(error.status===401){authScreen();return;}syncNotice.hidden=false;syncNotice.replaceChildren(make('span','Could not load account settings: '+error.message));
  const retry=make('button','Retry','chroma-action secondary');retry.onclick=()=>start(account);const signIn=make('button','Sign in again','chroma-action secondary');signIn.onclick=async()=>{try{await api('/api/logout',{},8000);}catch{}authScreen();};syncNotice.append(retry,signIn);
 }
}
window.addEventListener('online',()=>sync?.flush().catch(()=>{}));
document.addEventListener('visibilitychange',()=>{if(document.hidden)sync?.flush().catch(()=>{});else {pollInbox();if(ready)refreshGallery();}});

actions.addEventListener('click',e=>{const b=e.target.closest('[data-tab-id]');if(!b)return;const tab=tabs.find(t=>t.id===b.dataset.tabId);if(!tab)return;if(e.target.closest('.sidebar-tab-close'))closeTab(tab);else navigate(tab);});
for(const b of $$('[data-scene]'))b.onclick=()=>openScene(b.dataset.scene);
$('#new-tab-btn').onclick=newTab;$('#cloud-sync-btn').onclick=()=>openScene('account');
$('#nav-back-btn').onclick=()=>{if(current.scene==='browser')return browserStep(-1);if(historyIndex>0){historyIndex--;const tab=tabs.find(t=>t.id===history[historyIndex]);if(tab)navigate(tab,false);}};$('#nav-forward-btn').onclick=()=>{if(current.scene==='browser')return browserStep(1);if(historyIndex<history.length-1){historyIndex++;const tab=tabs.find(t=>t.id===history[historyIndex]);if(tab)navigate(tab,false);}};$('#nav-reload-btn').onclick=()=>{if(current.scene==='browser')disposeBrowser(current);render();};
const mobile=matchMedia('(max-width:760px)'),drawerToggle=$('#sidebar-toggle-btn'),drawer=$('.sidebar');
function setDrawer(open,restore=false){
 document.body.classList.toggle('drawer-nav-open',open&&mobile.matches);
 if(mobile.matches){drawer.inert=!open;drawerToggle.setAttribute('aria-expanded',String(open));drawerToggle.setAttribute('aria-label',open?'Close sidebar':'Open sidebar');if(open)$('#mobile-sidebar-close').focus();else if(restore)drawerToggle.focus();}
 else{drawer.inert=false;drawerToggle.setAttribute('aria-expanded',String(!document.body.classList.contains('sidebar-collapsed')));drawerToggle.setAttribute('aria-label','Toggle sidebar');}
}
function closeDrawer(){if(mobile.matches)setDrawer(false);}
drawerToggle.onclick=()=>{if(mobile.matches)setDrawer(!document.body.classList.contains('drawer-nav-open'));else{const collapsed=document.body.classList.toggle('sidebar-collapsed');document.body.style.setProperty('--sidebar-w',collapsed?'64px':'240px');document.body.style.setProperty('--rail-w',collapsed?'64px':'240px');setDrawer(false);}};
$('#mobile-sidebar-close').onclick=()=>setDrawer(false,true);
$('#mobile-sidebar-backdrop').onclick=()=>setDrawer(false,true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('drawer-nav-open'))setDrawer(false,true);});
mobile.addEventListener('change',()=>{if(mobile.matches){document.body.style.removeProperty('--sidebar-w');document.body.style.removeProperty('--rail-w');}else if(document.body.classList.contains('sidebar-collapsed')){document.body.style.setProperty('--sidebar-w','64px');document.body.style.setProperty('--rail-w','64px');}setDrawer(false);});
setDrawer(false);
$('#sidebar-nav-collapse-btn').onclick=()=>{const collapsed=$('#sidebar-nav-section').classList.toggle('collapsed');$('#sidebar-nav-collapse-label').textContent=collapsed?'Expand':'Collapse';$('#sidebar-nav-collapse-btn').setAttribute('aria-expanded',String(!collapsed));};
$('#focus-btn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
document.addEventListener('keydown',e=>{if(!user||!ready)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='t'){e.preventDefault();newTab();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!$('#root').inert){e.preventDefault();openCommandPalette();}});document.addEventListener('visibilitychange',updateMotion);matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',updateMotion);
privacyCover.setLocked(true);applyPreferences(preferences);updateMotion();api('/api/me',undefined,12000).then(data=>data.user?start(data.user):authScreen()).catch(()=>authScreen());

function openCommandPalette(){
 const old=document.querySelector('.c12-palette');if(old){old.close();old.remove();return;}
 const dialog=make('dialog',null,'c12-palette'),search=make('input'),list=make('div',null,'c12-list');
 search.type='search';search.placeholder='Where do you want to go?';search.setAttribute('aria-label','Search commands');
 const commands=[['Home',()=>navigate(tabs[0])],['Apps & games',()=>openScene('apps')],['Community',()=>openScene('chat')],['Messages & friends',()=>openScene('connections')],['Cloaker',()=>openScene('cloaker')],['Inbox',()=>openScene('inbox')],['Prism AI',()=>openScene('ai')],['Settings',()=>openScene('settings')],['Account',()=>openScene('account')],['New tab',newTab]];
 function close(){dialog.close();dialog.remove();}
 function draw(){list.replaceChildren();for(const [label,run] of commands.filter(x=>x[0].toLowerCase().includes(search.value.trim().toLowerCase()))){const b=make('button',label,'c12-button');b.type='button';b.onclick=()=>{close();run();};list.append(b);}}
 search.oninput=draw;search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click();}if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus();}};
 dialog.oncancel=e=>{e.preventDefault();close();};dialog.append(search,list);document.body.append(dialog);draw();dialog.showModal();search.focus();
}
