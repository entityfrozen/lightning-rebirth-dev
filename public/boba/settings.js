import {chromaThemes,resolveChromaTheme} from './chroma-themes.js';
import {openAboutBlank} from './about-blank.js';
import {installBrowserHealth} from './browser-health.js';
import {$,$$,ico,lic,THEMES,ACCENTS,applyPrefs,segThumb,api} from './common.js';
const identityPresets={
 celestial:['Chroma','/assets/chroma/mark.svg'],
 workspace:['Workspace','/assets/chroma/mark.svg'],
 notes:['My Notes','/assets/chroma/mark.svg'],
 dcss:['DCSS Portal','https://www.google.com/s2/favicons?domain=portal.dcssga.org&sz=64'],
 classroom:['Google Classroom','https://ssl.gstatic.com/classroom/favicon.ico'],
 docs:['Google Docs','https://www.google.com/s2/favicons?domain=docs.google.com&sz=64'],
 drive:['Google Drive','https://drive.google.com/favicon.ico'],
 clever:['Clever | Portal','https://clever.com/favicon.ico'],
 canvas:['Dashboard','https://canvas.instructure.com/favicon.ico'],
 wikipedia:['Wikipedia','https://www.wikipedia.org/static/favicon/wikipedia.ico'],
 custom:['','/assets/chroma/mark.svg']
};
const fallbackIcon='/assets/chroma/mark.svg';
const validIcon=value=>{try{const url=new URL(value,location.origin);return url.protocol==='https:'||url.origin===location.origin?url.href:fallbackIcon}catch{return fallbackIcon}};
const tabIdentity=()=>{const stored=localStorage.getItem('boba.tab.preset')||'celestial';const preset=stored==='brightpath'?'celestial':stored;const item=identityPresets[preset]||identityPresets.celestial;const title=preset==='custom'?localStorage.getItem('boba.tab.title'):item[0];const customIcon=localStorage.getItem('boba.tab.icon');return {preset,title:String(title||'Chroma').slice(0,70),icon:validIcon(preset==='custom'?customIcon:item[1])}};

export function applyTabAppearance(){
 const identity=tabIdentity();document.title=identity.title;
 let icon=document.querySelector('link[rel="icon"]');
 if(!icon){icon=document.createElement('link');icon.rel='icon';document.head.append(icon)}
 icon.href=identity.icon;
 if(window.parent!==window){
  try{window.parent.postMessage({type:'celestial:appearance',title:identity.title,icon:identity.icon},location.origin)}catch{}
 }
 document.dispatchEvent(new CustomEvent('celestial:tab-appearance',{detail:identity}));
 return identity;
}
const accountSave=()=>window.dispatchEvent(new Event('celestial:save-workspace'));
export const settings = {
  html: () => `
    <div class="set chroma-settings">
      <header class="chroma-scene-heading"><h1>Settings</h1><p>Make Chroma yours.</p></header>
      <nav class="chroma-settings-nav" aria-label="Settings sections">
        <a href="#chroma-appearance">Appearance</a><a href="#chroma-browser-settings">Browser</a><a href="#chroma-tab-settings">Tab</a><a href="#chroma-preferences">Preferences</a>
      </nav>
      <section class="chroma-settings-section" id="chroma-appearance">
        <h2>Appearance</h2><p class="chroma-setting-description">Choose how the workspace looks.</p>
        <div class="chroma-theme-gallery" data-themes>
          ${chromaThemes.map(([id,name,description])=>`<button class="thm chroma-theme-card" data-v="${id}" type="button" aria-label="${name}" aria-pressed="false"><span class="chroma-theme-preview" data-preview="${id}"><i></i><b><i></i><i></i><i></i></b></span><span class="chroma-theme-name">${name}</span><small>${description}</small></button>`).join('')}
        </div>
        <div class="chroma-settings-card">
          <div class="lr"><div><h3>Visual effects</h3><small>Reduce background motion and blur on slower devices.</small></div><div class="seg" data-fx><span class="th"></span><button type="button" data-v="full">Full</button><button type="button" data-v="lite">Lite</button></div></div>
          <div class="lr"><div><h3>AI in sidebar</h3><small>Show or hide the AI workspace.</small></div><label class="native-pref-switch"><input type="checkbox" data-show-ai aria-label="Show AI in sidebar"></label></div>
        </div>
      </section>
      <section class="chroma-settings-section" id="chroma-browser-settings">
        <h2>Browser</h2><div class="chroma-settings-card">
          <div class="lr"><h3>Connection</h3><span class="netst"><i data-cn></i><span data-cnm>Checking</span></span></div>
          <div class="lr"><h3>Browser engine</h3><span>Chroma Core</span></div>
          <p class="native-tab-note">Some websites need features that the embedded browser does not support. Open those websites directly.</p>
          <div class="lr"><h3>Page health</h3><div class="chroma-inline-actions"><button class="btn s" type="button" data-browser-test>Test page</button><button class="btn s" type="button" data-browser-copy>Copy report</button><button class="btn s" type="button" data-browser-clear>Clear</button></div></div>
          <pre class="chroma-diagnostics" data-browser-log aria-label="Browser diagnostics"></pre>
        </div>
      </section>
      <section class="chroma-settings-section" id="chroma-tab-settings">
        <h2>Tab appearance</h2><div class="chroma-settings-card">
          <div class="lr"><h3>Title and icon</h3><select data-tab aria-label="Tab appearance">${Object.entries(identityPresets).map(([id,[name]])=>`<option value="${id}">${name||'Custom title & icon'}</option>`).join('')}</select></div>
          <div class="lr" data-custom-tab hidden><h3>Custom title</h3><label class="fld"><input data-tab-title maxlength="70" aria-label="Tab title"></label></div>
          <div class="lr" data-custom-icon hidden><h3>Custom icon URL</h3><label class="fld"><input type="url" data-tab-icon maxlength="500" placeholder="https://example.com/favicon.ico" aria-label="Custom favicon URL"></label></div>
          <div class="lr native-tab-preview"><img data-preview-icon width="28" height="28" alt=""><div><h3 data-preview-title>Chroma</h3><small>Tab preview</small></div><button class="btn s" type="button" data-tab-reset>Reset</button></div>
          <p class="native-tab-note">Changes only affect the title and icon, not browser history or network activity.</p>
          <div class="lr"><h3>Open in about:blank</h3><button type="button" class="btn s" data-tab-blank>Open tab</button></div>
        </div>
      </section>
      <section class="chroma-settings-section" id="chroma-preferences"><h2>Preferences</h2><div class="chroma-settings-card">
        <div class="lr"><div><h3>Confirm before closing</h3><small>Ask before leaving this tab.</small></div><label class="native-pref-switch"><input type="checkbox" data-prevent-close aria-label="Confirm before closing"></label></div>
        <div class="lr"><h3>Account sync</h3><span class="netst" data-account-sync>Saving preferences across devices</span></div>
        <div class="lr"><h3>Reset appearance preferences</h3><button class="btn s" type="button" data-reset>Reset</button></div>
      </div></section>
    </div>`,


  mount(root){
    const paint=()=>{applyPrefs();const p=resolveChromaTheme(localStorage.getItem('celestial.boba.theme'));window.dispatchEvent(new Event('celestial:reimu-refresh'));for(const b of root.querySelectorAll('.thm')){const active=b.dataset.v===p;b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active));}for(const b of root.querySelectorAll('.sw'))b.classList.toggle('on',Number(b.dataset.i)===Number(localStorage.getItem('boba.accent')??(p==='viper'?ACCENTS.length-1:0)));const seg=$('[data-fx]',root);for(const b of seg.querySelectorAll('button'))b.classList.toggle('on',b.dataset.v===document.documentElement.dataset.fx);segThumb(seg)};
    root.addEventListener('click',e=>{const anchor=e.target.closest('.chroma-settings-nav a');if(anchor){e.preventDefault();root.querySelector(anchor.getAttribute('href'))?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;}const t=e.target.closest('.thm'),a=e.target.closest('.sw'),f=e.target.closest('[data-fx] button');if(t){localStorage.setItem('celestial.boba.theme',t.dataset.v);if(t.dataset.v==='touhou')requestAnimationFrame(()=>window.dispatchEvent(new Event('celestial:reimu-activated')))}if(a)localStorage.setItem('boba.accent',a.dataset.i);if(f)localStorage.setItem('boba.fx',f.dataset.v);if(e.target.closest('[data-reset]')){for(const k of ['celestial.boba.theme','boba.accent','boba.fx'])localStorage.removeItem(k)}paint();accountSave()});
    api('/api/browser/status').then(d=>{
      $('[data-cnm]',root).textContent=d.available?'Available':'Unavailable';
    }).catch(()=>{$('[data-cnm]',root).textContent='Offline'});
    installBrowserHealth(root,api);
     const closeToggle=$('[data-prevent-close]',root);
    closeToggle.checked=localStorage.getItem('boba.preventClose')!=='false';
    closeToggle.onchange=()=>{localStorage.setItem('boba.preventClose',String(closeToggle.checked));accountSave()};
    const showAi=$('[data-show-ai]',root);
    showAi.checked=localStorage.getItem('boba.dock.ai')!=='false';
    showAi.onchange=()=>{localStorage.setItem('boba.dock.ai',String(showAi.checked));window.dispatchEvent(new Event('celestial:dock-settings'));accountSave()};
    const tab=$('[data-tab]',root),title=$('[data-tab-title]',root),iconInput=$('[data-tab-icon]',root);
    tab.value=(localStorage.getItem('boba.tab.preset')||'celestial').replace(/^brightpath$/,'celestial');title.value=localStorage.getItem('boba.tab.title')||'';iconInput.value=localStorage.getItem('boba.tab.icon')||'';
    const tabPaint=()=>{const custom=tab.value==='custom';$('[data-custom-tab]',root).hidden=!custom;$('[data-custom-icon]',root).hidden=!custom;
      const identity=applyTabAppearance();$('[data-preview-title]',root).textContent=identity.title;
      const preview=$('[data-preview-icon]',root);preview.src=identity.icon;preview.onerror=()=>{preview.onerror=null;preview.src=fallbackIcon};
    };
    tab.onchange=()=>{localStorage.setItem('boba.tab.preset',tab.value);tabPaint();accountSave()};
    title.oninput=()=>{localStorage.setItem('boba.tab.title',title.value);tabPaint();accountSave()};
    iconInput.onchange=()=>{localStorage.setItem('boba.tab.icon',iconInput.value.trim());tabPaint();accountSave()};
    $('[data-tab-blank]',root).onclick=()=>{
     const identity=applyTabAppearance();
     const result=openAboutBlank(location.origin+'/',{title:identity.title,icon:identity.icon,preventClose:closeToggle.checked});
     if(!result.ok)alert(result.message);
    };
    $('[data-tab-reset]',root).onclick=()=>{for(const key of ['boba.tab.preset','boba.tab.title','boba.tab.icon'])localStorage.removeItem(key);tab.value='celestial';title.value='';iconInput.value='';tabPaint();accountSave()};
    tabPaint();
    window.addEventListener('celestial:workspace-sync',e=>{const indicator=$('[data-account-sync]',root);if(indicator)indicator.textContent=e.detail?.ok?'Saved to your account':'Not synced — will retry when online'});
    paint();return paint;
  }
};
