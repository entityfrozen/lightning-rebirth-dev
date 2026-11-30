import {mountBrowser} from './browser.js';
const result=document.querySelector('#result');
const stage=document.querySelector('#stage');
const targets={example:'https://example.com/',google:'https://www.google.com/search?q=example'};
const target=targets[new URL(location.href).searchParams.get('site')]||targets.example;
const user=await fetch('/api/me',{credentials:'same-origin'}).then(r=>r.json()).catch(()=>null);
if(!user?.user)result.textContent='Sign in required';
else{
 mountBrowser(stage,{url:target});
 const update=()=>{
  const state=stage.querySelector('.browser-state')?.textContent||'Starting';
  const hint=stage.querySelector('.browser-notice span')?.textContent||'';
  result.textContent=state+(hint?' — '+hint:'');
  if(['Embedded page','Unavailable','External'].includes(state)||(state==='VanilliaPXY'&&!hint))result.dataset.complete='true';
 };
 new MutationObserver(()=>{const before=result.textContent;update();if(result.textContent===before)return;}).observe(stage,{childList:true,subtree:true,characterData:true});
 update();
}
