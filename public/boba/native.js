import {installCloseGuard} from './close-guard.js';
import {mountReimuEffects} from './reimu-effects.js';
import {startAccountSync,queueAccountSave} from './account-sync.js';
import {mountShell} from './shell.js';
import {viewMarker} from './view-markers.js';
import {$,$$,ico,api,applyPrefs,migrateViperAppearance} from './common.js';
import {mountBrowser} from './browser.js';
import {mountChroma} from './chroma-workspace.js';
import {mountGames,mountMedia} from './chroma-apps.js';
import {mountAsk,mountAccount} from './native-views.js';
import {mountChat} from './chat.js';
import {settings} from './settings.js';
import {mountAdmin} from './admin.js';
import {N} from './icons.js';
mountShell();
applyPrefs();
mountReimuEffects();
async function start(){
 const data=await api('/api/me');
 if(!data.user){
  if(window.parent!==window){
   try{window.parent.postMessage({type:'celestial:auth-required'},location.origin)}catch{}
  }
  location.replace('/login');return
 }
 const user=data.user,views=$('#views'),dock=$('#dock');
 installCloseGuard();
 // An account sync outage must never prevent the local workspace from opening.
 try{await startAccountSync(user)}catch(error){console.warn('Account preferences unavailable:',error)}
 if(migrateViperAppearance())queueAccountSave();
 applyPrefs();
 window.dispatchEvent(new Event('celestial:reimu-refresh'));
 const items=[['home','Home','star'],['browser','Browser','web'],['games','Games','games'],['roblox','Roblox','roblox'],['music','Music','music'],['movies','Movies','movies'],['chat','Chat','discord'],['ai','Ask','ask'],['settings','Settings','settings'],['account','Account','user']];
 if(user.role==='admin')items.splice(items.length-1,0,['admin','Administration','shield']);
 const view=id=>$('[data-view="'+viewMarker(id)+'"]');
 let current='home',paintSettings=()=>{},loadAdmin=()=>{},loadGames=()=>{},chroma=null;
 const mountSafely=(name,element,callback)=>{
  try{return callback()}catch(error){
   console.error('Chroma '+name+' startup failed:',error);
   element.replaceChildren();
   const message=document.createElement('p');
   message.className='native-start-error';
   message.textContent=name+' is temporarily unavailable: '+error.message;
   element.append(message);
   return null;
  }
 };
 const browser=mountSafely('Browser',view('browser'),()=>mountBrowser(view('browser')))||{tabs:[],navigate(){},available:false};
 const open=url=>{navigate('browser');browser.navigate(url,true)};

 function navigate(id){
  if(!items.some(x=>x[0]===id)||(id==='ai'&&localStorage.getItem('boba.dock.ai')==='false'))id='home';
  current=id;
  if(id!=='browser'){$('[data-wv]')?.classList.remove('max');dock.classList.remove('hide')}
  const active=id;
  for(const el of views.querySelectorAll('.view')){const on=el.dataset.view===viewMarker(active);el.classList.toggle('on',on);el.setAttribute('aria-hidden',String(!on));el.inert=!on}
  for(const el of dock.querySelectorAll('.dk')){const on=el.dataset.section===viewMarker(id);el.classList.toggle('on',on);el.setAttribute('aria-current',on?'page':'false')}
  if(id==='browser'&&browser.available!==false&&!browser.tabs.length) $('[data-wnew]')?.click();
  chroma?.sync(id);
  if(id==='games')loadGames();
  if(id==='settings')paintSettings();
  if(id==='admin')loadAdmin();
  // Short public URL: page selection stays in memory rather than the address bar.
  sessionStorage.setItem('celestial.lastView',id);
  if(location.pathname!=='/'||location.hash)history.replaceState(null,'','/');
 }
 const updateDock=()=>{
  const ai=$('.dk[data-section="'+viewMarker('ai')+'"]',dock);
  if(ai)ai.hidden=localStorage.getItem('boba.dock.ai')==='false';
  if(current==='ai'&&ai?.hidden)navigate('home');
  else chroma?.sync(current);
 };
 window.addEventListener('celestial:dock-settings',updateDock);
 for(const [id,label,key] of items){const b=document.createElement('button');b.type='button';b.className='dk'+(id==='account'?' native-profile':'');b.dataset.section=viewMarker(id);b.title=label;b.setAttribute('aria-label',label);b.innerHTML='<span class="t">'+(id==='home'?'<img src="/assets/chroma/mark.svg" alt="" class="cel-dock-star">':id==='ai'?ico('ask'):N[key]?'<svg viewBox="0 0 24 24" aria-hidden="true">'+N[key]+'</svg>':ico(key))+'</span><span class="viper-nav-label">'+label+'</span>';b.onclick=()=>navigate(id);dock.append(b)}
 chroma=mountChroma(document.getElementById('root'),browser,user,navigate,items);
 loadGames=mountSafely('Games',view('games'),()=>mountGames(view('games')))||(()=>{});
 for(const id of ['music','movies','roblox'])mountSafely(id,view(id),()=>mountMedia(view(id),id));
 mountSafely('AI',view('ai'),()=>mountAsk(view('ai'),user));
 mountSafely('Chat',view('chat'),()=>mountChat(view('chat'),user));
 mountSafely('Account',view('account'),()=>mountAccount(view('account'),user));
 if(user.role==='admin')loadAdmin=mountSafely('Administration',view('admin'),()=>mountAdmin(view('admin'),user))||(()=>{});
 mountSafely('Settings',view('settings'),()=>{
  view('settings').innerHTML=settings.html();
  paintSettings=settings.mount(view('settings'));
 });
 updateDock();
 views.hidden=false;dock.hidden=false;
 navigate(location.hash.slice(1)||sessionStorage.getItem('celestial.lastView')||'home');
  // Report readiness after account validation and actual Boba app mounting.
  // An iframe load alone does not prove the authenticated workspace opened.
  if(window.parent!==window){
    try{window.parent.postMessage({type:'celestial:workspace-ready'},location.origin)}catch{}
  }
 window.addEventListener('hashchange',()=>{if(location.hash)navigate(location.hash.slice(1))});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dock.classList.contains('hide')){$('[data-wv]').classList.remove('max');dock.classList.remove('hide')}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='l'){e.preventDefault();navigate('browser');$('[data-omni]').focus()}});
}
start().catch(err=>{
 console.error('Chroma critical startup failure:',err);
 if(window.parent!==window){
  try{window.parent.postMessage({type:'celestial:workspace-failed'},location.origin)}catch{}
 }
 const p=document.createElement('p');p.className='native-start-error';
 p.textContent='Unable to load Chroma: '+err.message;
 document.body.append(p);
});
