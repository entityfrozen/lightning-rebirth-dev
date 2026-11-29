import './chroma.css';
import {esc,ico} from './common.js';
import {mountBackdrop} from './chroma-background.js';

const paths={
 home:'<path d="M3 10 12 3l9 7v11H3z"/><path d="M9 21v-8h6v8"/>',
 toggle:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
 back:'<path d="m12 19-7-7 7-7M19 12H5"/>',
 fwd:'<path d="M5 12h14m-7-7 7 7-7 7"/>',
 reload:'<path d="M3 12a9 9 0 0 1 16-6l2 2m0-5v5h-5M21 12a9 9 0 0 1-16 6l-2-2m0 5v-5h5"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.34-4.34"/>',
 focus:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
 plus:'<path d="M5 12h14m-7-7v14"/>',
 web:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 chat:'<path d="M21 11a9 9 0 0 1-9 9c-2 0-4-.5-5-1l-5 2 2-5a9 9 0 1 1 17-5Z"/>',
 ai:'<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="8" y="8" width="8" height="8" rx="1"/><path d="M9 2v2m6-2v2M9 20v2m6-2v2M2 9h2m-2 6h2m16-6h2m-2 6h2"/>'
};
const icon=key=>paths[key]?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">'+paths[key]+'</svg>':ico(key);
const shortcuts=[
 ['youtube','YouTube','https://www.youtube.com/','<svg viewBox="0 0 24 24"><rect x="1" y="5" width="22" height="14" rx="4" fill="#f03"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>'],
 ['discord','Discord','https://discord.com/app',ico('discord')],
 ['spotify','Spotify','https://open.spotify.com/','<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#1ed760"/><path d="M6 9c5-2 10-1 13 1M7 13c4-1 8-.5 11 1M8 16c3-.8 6-.4 8 1" stroke="#111" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>'],
 ['instagram','Instagram','https://www.instagram.com/','<svg viewBox="0 0 24 24" fill="none" stroke="#ed73bc" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#ed73bc"/></svg>']
];

export function mountChroma(root,browser,user,navigate,items){
 const html=document.documentElement;
 html.classList.add('chroma-ui');
 const shell=document.createElement('div');
 shell.id='chroma-shell';
 const nav=(key,name,svg)=>`<button class="sidebar-nav-item" type="button" data-app="${key}">${svg}<span>${esc(name)}</span></button>`;
 const btn=(key,label)=>`<button class="nav-btn ${key==='focus'?'focus-btn':''}" type="button" data-action="${key}" aria-label="${label}" title="${label}">${icon(key)}</button>`;
 shell.innerHTML=`
 <div class="chroma-bg" aria-hidden="true"></div>
 <aside class="sidebar" aria-label="Workspace">
  <div class="sidebar-shortcuts">${shortcuts.map(([id,name,url,svg])=>`<button class="sidebar-shortcut" type="button" data-shortcut="${id}" title="${name}" aria-label="${name}">${svg}</button>`).join('')}</div>
  <div class="sidebar-divider"></div>
  <div class="sidebar-section-label">Tabs <button class="sidebar-section-add" type="button" data-action="new">${icon('plus')} New Tab</button></div>
  <div class="sidebar-tabs" aria-label="Open tabs"></div>
  <div class="sidebar-bottom-nav"><div class="sidebar-divider"></div><div class="sidebar-nav-grid">${items.filter(([id])=>id!=='home'&&id!=='browser').map(([id,label,key])=>nav(id,id==='ai'?'AI':label,icon(id==='ai'?'ai':id==='chat'?'chat':key))).join('')}</div></div>
 </aside>
 <header class="topbar">
  ${btn('toggle','Toggle sidebar')}${btn('back','Back')}${btn('fwd','Forward')}${btn('reload','Reload')}
  <form class="url-bar" data-form="url">${icon('search')}<div class="url-bar-input-wrap"><input id="chroma-address" aria-label="Address" autocomplete="off" placeholder="Search or enter website name"></div></form>
  ${btn('focus','Fullscreen')}
  <button class="cloud-sync" type="button" data-app="account" aria-label="Account">${ico('user')}<span class="cloud-sync-name">${esc(user.username)}</span></button>
 </header>
 <section class="center-content" aria-label="Home"><h1 class="chroma-title">chroma</h1>
  <form class="search" data-form="home">${icon('search')}<input aria-label="Search" autocomplete="off" placeholder="Search anything..."></form>
  <div class="quick-links">${[['browser','Browser','web'],['ai','AI','ai'],['chat','Chat','chat'],['settings','Settings','settings']].map(([key,name,i])=>`<button type="button" class="quick-link" data-app="${key}">${icon(i)}${name}</button>`).join('')}</div>
 </section><div class="home-status">chroma</div>`;
 root.append(shell);
 mountBackdrop(shell.querySelector('.chroma-bg'));
 let current='home';
 const home=shell.querySelector('.center-content'),status=shell.querySelector('.home-status'),list=shell.querySelector('.sidebar-tabs'),address=shell.querySelector('#chroma-address');
 const browserView=()=>document.querySelector('#views [aria-label="Browser"]');
 const action=query=>browserView()?.querySelector(query)?.click();
 const tabs=()=>Array.isArray(browser.tabs)?browser.tabs:[];
 const selected=()=>tabs().find(t=>t.id===browser.active);
 function sync(id=current){
  current=id;
  html.classList.toggle('chroma-home',id==='home');
  home.hidden=status.hidden=id!=='home';
  const existing=selected();
  list.innerHTML=`<button type="button" class="sidebar-tab${id==='home'?' active':''}" data-app="home">${icon('home')}<span class="sidebar-tab-label">Home</span></button>`+tabs().map(t=>`<div class="chroma-tab-row"><button type="button" class="sidebar-tab${id==='browser'&&t.id===existing?.id?' active':''}" data-browser-tab="${Number(t.id)}">${icon('web')}<span class="sidebar-tab-label">${esc(t.name||t.title||'New tab')}</span></button><button type="button" class="chroma-close" data-close-tab="${Number(t.id)}" aria-label="Close tab">×</button></div>`).join('');
  for(const el of shell.querySelectorAll('[data-app]')){
   el.setAttribute('aria-current',el.dataset.app===id?'page':'false');
   if(el.dataset.app==='ai')el.hidden=localStorage.getItem('boba.dock.ai')==='false';
  }
  if(document.activeElement!==address)address.value=id==='browser'?(existing?.url||''):'';
  for(const key of ['back','fwd','reload'])shell.querySelector(`[data-action="${key}"]`).disabled=id!=='browser'||!existing;
 }
 function open(value){if(!value.trim())return;navigate('browser');if(browser.available!==false)void browser.navigate(value.trim(),false);address.blur();}
 function openNew(){const had=tabs().length;navigate('browser');if(had)action('[data-wnew]');address.focus();}
 shell.addEventListener('submit',event=>{
  const form=event.target.closest('[data-form]');if(!form)return;event.preventDefault();open(form.querySelector('input').value);
 });
 shell.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.app){navigate(button.dataset.app);html.classList.remove('chroma-mobile-rail');return;}
  if(button.dataset.shortcut){const item=shortcuts.find(s=>s[0]===button.dataset.shortcut);if(item)open(item[2]);html.classList.remove('chroma-mobile-rail');return;}
  if(button.dataset.browserTab){navigate('browser');action(`[data-tab="${Number(button.dataset.browserTab)}"]`);html.classList.remove('chroma-mobile-rail');return;}
  if(button.dataset.closeTab){browserView()?.querySelector(`[data-tab="${Number(button.dataset.closeTab)}"]`)?.querySelector('[data-close]')?.click();return;}
  switch(button.dataset.action){
   case 'toggle':html.classList.toggle(matchMedia('(max-width:700px)').matches?'chroma-mobile-rail':'chroma-rail-hidden');break;
   case 'new':openNew();html.classList.remove('chroma-mobile-rail');break;
   case 'back':case 'fwd':case 'reload':action(`[data-wb="${button.dataset.action}"]`);break;
   case 'focus':if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});else html.requestFullscreen?.().catch(()=>{});break;
  }
 });
 const browserTabs=browserView()?.querySelector('[data-tabs]');
 if(browserTabs)new MutationObserver(()=>sync()).observe(browserTabs,{childList:true,subtree:true,attributes:true});
 document.addEventListener('keydown',event=>{
  if(!(event.ctrlKey||event.metaKey))return;
  if(event.key.toLowerCase()==='l'){event.preventDefault();event.stopImmediatePropagation();address.focus();address.select();}
  if(event.key.toLowerCase()==='t'){event.preventDefault();event.stopImmediatePropagation();openNew();}
 },true);
 sync();return {sync};
}
