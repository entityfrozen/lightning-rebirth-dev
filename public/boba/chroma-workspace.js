import './chroma.css';
import './chroma-scenes.css';
import {esc,ico} from './common.js';
import {mountBackdrop} from './chroma-background.js';
import {paths,brands} from './chroma-icons.js';

const icon=key=>paths[key]?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'+paths[key]+'</svg>':ico(key);
const defaults=[
 ['youtube','YouTube','https://www.youtube.com/',brands.youtube],
 ['discord','Discord','https://discord.com/app',ico('discord')],
 ['google','Google','https://www.google.com/',brands.google],
 ['spotify','Spotify','https://open.spotify.com/',brands.spotify],
 ['instagram','Instagram','https://www.instagram.com/',ico('web')]
];
function validSite(value){
 try{const url=new URL(value.includes('://')?value:'https://'+value);
 return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
function readShortcuts(key){
 try{const saved=JSON.parse(localStorage.getItem(key));
 if(Array.isArray(saved))return saved.filter(a=>Array.isArray(a)&&typeof a[0]==='string'&&typeof a[1]==='string'&&typeof a[2]==='string'&&validSite(a[2])).slice(0,15).map(([id,name,url])=>[id,name.slice(0,60),validSite(url),defaults.find(d=>d[0]===id)?.[3]||icon('web')]);
 }catch{}
 return defaults.slice();
}

export function mountChroma(root,browser,user,navigate,items){
 const html=document.documentElement;
 const shortcutKey='chroma.shortcuts.'+String(user.id||user.username);
 let shortcuts=readShortcuts(shortcutKey);
 html.classList.add('chroma-ui');
 const shell=document.createElement('div');
 shell.id='chroma-shell';
 const nav=(key,name,svg)=>`<button class="sidebar-nav-item" type="button" data-app="${key}">${svg}<span>${esc(name)}</span></button>`;
 const btn=(key,label)=>`<button class="nav-btn ${key==='focus'?'focus-btn':''}" type="button" data-action="${key}" aria-label="${label}" title="${label}">${icon(key)}</button>`;
 shell.innerHTML=`
 <div class="chroma-bg" aria-hidden="true"></div>
 <aside class="sidebar" aria-label="Workspace">
  <div class="sidebar-shortcuts"></div>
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
  <div class="quick-links">${[['games','Games','games'],['music','Music','music'],['movies','Movies','movies'],['ai','AI','ai'],['chat','Chat','chat']].map(([key,name,i])=>`<button type="button" class="quick-link" data-app="${key}">${icon(i)}${name}</button>`).join('')}</div>
 </section><div class="home-status">chroma</div>`;
 root.append(shell);
 mountBackdrop(shell.querySelector('.chroma-bg'));
 const shortcutGrid=shell.querySelector('.sidebar-shortcuts');
 function paintShortcuts(){
  shortcutGrid.innerHTML=shortcuts.map(([id,name,url,svg])=>`<div class="chroma-shortcut-wrap"><button class="sidebar-shortcut" type="button" data-shortcut="${esc(id)}" title="${esc(name)}" aria-label="${esc(name)}">${svg}</button><button class="chroma-shortcut-remove" type="button" data-remove-shortcut="${esc(id)}" aria-label="Remove ${esc(name)}">−</button></div>`).join('')+`<button class="sidebar-shortcut" type="button" data-action="add-shortcut" aria-label="Add shortcut">${icon('plus')}</button>`;
 }
 function saveShortcuts(){
  try{localStorage.setItem(shortcutKey,JSON.stringify(shortcuts.map(([id,name,url])=>[id,name,url])));}catch{}
  paintShortcuts();
 }
 paintShortcuts();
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
  if(button.dataset.removeShortcut){shortcuts=shortcuts.filter(x=>x[0]!==button.dataset.removeShortcut);saveShortcuts();return;}
  if(button.dataset.shortcut){const item=shortcuts.find(s=>s[0]===button.dataset.shortcut);if(item)open(item[2]);html.classList.remove('chroma-mobile-rail');return;}
  if(button.dataset.browserTab){navigate('browser');action(`[data-tab="${Number(button.dataset.browserTab)}"]`);html.classList.remove('chroma-mobile-rail');return;}
  if(button.dataset.closeTab){browserView()?.querySelector(`[data-tab="${Number(button.dataset.closeTab)}"]`)?.querySelector('[data-close]')?.click();return;}
  switch(button.dataset.action){
   case 'add-shortcut':{
    if(shortcuts.length>=15)return;
    const input=prompt('Website address');if(input===null)return;
    const url=validSite(input.trim());if(!url){alert('Enter a valid HTTP or HTTPS address.');return;}
    const label=prompt('Shortcut name',new URL(url).hostname);if(!label?.trim())return;
    shortcuts.push([crypto.randomUUID(),label.trim().slice(0,60),url,icon('web')]);saveShortcuts();break;
   }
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
