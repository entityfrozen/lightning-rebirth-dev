import {brandAI} from './ai-brand.js';
import {defaults} from './preferences.js';
import {mountNameChanger} from './name-changer.js';
import {openEmbeddedTab} from './embedded-tab.js';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,action,cls='pref-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b;};
const accents=[['neutral','Silver','#c4c8d4'],['violet','Violet','#bba1ff'],['ocean','Ocean','#88bbff'],['mint','Mint','#85dcb9'],['rose','Rose','#f2a6bd']];
const sections=[
 ['appearance','Appearance','Color and motion','sun'],
 ['name','Cloaker','Tab title and favicon','label'],
 ['browser','Browser','Search and rendering','globe'],
 ['privacy','Privacy','Screen and artwork','shield'],
 ['chat','Community','Messaging preferences','chat'],
 ['ai','Prism','Assistant preferences','sparkles'],
 ['account','Account','Profile and access','user'],
 ['about','About','Version and maintenance','info']
];
const glyphs={label:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 8h18M7 6h.01M8 13h8m-8 3h5"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18"/>',shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',chat:'<path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-3.5-.7L4 20l1.2-4.5A8 8 0 1 1 20 11.5Z"/><path d="M8 11h8m-8 3h5"/>',sparkles:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5zM19 3v4m-2-2h4"/>',user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',search:'<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.innerHTML=glyphs[name]||glyphs.info;return svg;}
let lastSection='appearance';
export function mountSettings(stage,ctx){
 const {cloaker=false,user,api,getPreferences,updatePreferences,getPrivacy,getPrivacyPolicy,getGallery,refreshGallery,updatePersonalArtwork,updatePrivacy,getEngine,updateEngine,openScene}=ctx;
 if(cloaker){
  const page=el('section',null,'cloaker-page'),header=el('header',null,'cloaker-page-head'),identity=el('div',null,'cloaker-page-identity'),mark=el('span',null,'cloaker-mark');
  mark.append(icon('label'));const title=el('div');title.append(el('h1','Cloaker'),el('p','Customize your browser tab and save appearances.'));
  identity.append(mark,title);const launch=button('Open in about:blank',()=>{try{openEmbeddedTab(window,getPreferences());error.hidden=true;}catch(e){error.textContent=e.message;error.hidden=false;}},'pref-button cloaker-launch');
  const error=el('p',null,'cloaker-launch-error');error.hidden=true;error.setAttribute('role','alert');
  header.append(identity,launch);page.append(header,error);stage.append(page);mountNameChanger(page,{api,getPreferences,updatePreferences,user});return;
 }
 const root=el('section',null,'pref-shell'),aside=el('aside',null,'pref-sidebar'),main=el('div',null,'pref-main'),nav=el('nav',null,'pref-nav'),panel=el('div',null,'pref-panel'),status=el('p',null,'pref-status');
 const head=el('header',null,'pref-side-head');head.append(el('h1','Settings'));aside.append(head);
 const searchWrap=el('label',null,'pref-search'),search=el('input');search.type='search';search.placeholder='Find a setting';search.setAttribute('aria-label','Find a setting');searchWrap.append(icon('search'),search);aside.append(searchWrap,nav);
 const profile=el('div',null,'pref-profile'),avatar=el('span',user.username.slice(0,1).toUpperCase(),'pref-avatar'),identity=el('div');identity.append(el('strong',user.username),el('small',user.role.replaceAll('_',' ')));profile.append(avatar,identity);aside.append(profile);
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');main.append(status,panel);root.append(aside,main);stage.append(root);
 const menu=new Map(),visibleSections=sections.filter(([id])=>cloaker?id==='name':id!=='name');let active=cloaker?'name':lastSection==='name'?'appearance':lastSection,renderId=0;
 if(cloaker){root.classList.add('pref-cloaker');aside.hidden=true;}
 async function saved(result){status.textContent='Saving to your account…';let ok=false;try{ok=await result;}catch{}status.textContent=ok?'Saved to your account':'Not synced yet · retry from the sync notice';status.classList.toggle('pref-warning',!ok);}
 function change(key,value){saved(updatePreferences({...getPreferences(),[key]:value}));}
 function group(parent,title,description){const section=el('section',null,'pref-group'),heading=el('div',null,'pref-group-heading'),rows=el('div',null,'pref-card');heading.append(el('h3',title));if(description)heading.append(el('p',description));section.append(heading,rows);parent.append(section);return rows;}
 function row(parent,title,description,control){const line=el('div',null,'pref-row'),copy=el('div',null,'pref-copy');copy.append(el('strong',title),el('p',description));line.append(copy,control);parent.append(line);}
 function toggle(title,value,onChange){const label=el('label',null,'pref-switch'),input=el('input');input.type='checkbox';input.checked=value;input.setAttribute('aria-label',title);input.onchange=()=>onChange(input.checked);label.append(input,el('span',null,'pref-track'));return label;}
 function select(title,options,value,onChange){const control=el('select',null,'pref-select');control.setAttribute('aria-label',title);for(const [id,label] of options){const opt=el('option',label);opt.value=id;control.append(opt);}control.value=value;control.onchange=()=>onChange(control.value);return control;}
 function heading(container,id){const item=sections.find(x=>x[0]===id),h=el('header',null,'pref-page-head'),mark=el('span',null,'pref-page-icon');mark.append(icon(item[3]));const copy=el('div');const title=el('h2',item[1]);if(id==='ai')brandAI(title);copy.append(title,el('p',item[2]));h.append(mark,copy);container.append(h);}
 function drawSection(id,container,rev){
  heading(container,id);const p=getPreferences();
  if(id==='appearance'){
   const visual=group(container,'Personalization','Color and animation preferences.');
   const swatches=el('div',null,'pref-swatches');for(const [value,title,color] of accents){const b=button('',()=>{change('accent',value);for(const item of swatches.children)item.setAttribute('aria-pressed',String(item.dataset.value===value));},'pref-swatch');b.dataset.value=value;b.style.setProperty('--swatch',color);b.setAttribute('aria-label',title);b.title=title;b.setAttribute('aria-pressed',String(p.accent===value));swatches.append(b);}row(visual,'Accent color','Used for selected controls and highlights.',swatches);
   row(visual,'Animated background','Play the original Chroma background video.',toggle('Animated background',p.motion,v=>change('motion',v)));
   row(visual,'Reduce motion','Pause decorative motion and interface transitions.',toggle('Reduce motion',p.reducedMotion,v=>change('reducedMotion',v)));
  }
  if(id==='name'){const card=group(container,'Tab appearance','Change the title and favicon shown on your Chroma browser tab.');mountNameChanger(card,{api,getPreferences,updatePreferences,user});const launch=group(container,'Open in new tab');row(launch,'Open in about:blank','Open a full-page embedded view of Chroma. The built-in Chroma launcher preserves your role; external embeds remain member-only.',button('Open in about:blank',()=>{try{openEmbeddedTab(window,getPreferences());}catch(e){status.textContent=e.message;status.classList.add('pref-warning');}}));}
  if(id==='browser'){
   const card=group(container,'Browsing','Choose your default engine and search provider.');
   row(card,'Browser engine','Scramjet 2.1 uses its official Epoxy transport with a Libcurl retry. Other engines remain available.',select('Browser engine',[['interstellar','Interstellar · Epoxy'],['scramjet2','Scramjet 2.1 · Official'],['scramjet','Scramjet 1.1 · Libcurl'],['ultraviolet','Ultraviolet · Libcurl']],getEngine(),v=>saved(updateEngine(v))));
   row(card,'Search engine','Used when entering search terms in the home or address bar.',select('Search engine',[['google','Google'],['bing','Bing'],['duckduckgo','DuckDuckGo']],p.search,v=>change('search',v)));
   const info=group(container,'Compatibility');
   row(info,'Website support','Public HTTP and HTTPS domains are supported. Private networks and destinations blocked by the hosting provider cannot be reached.',el('span','Public web','pref-pill'));
  }
  if(id==='privacy'){
   const card=group(container,'Screen privacy','The cover appears when Chroma loses focus. It is not an operating-system screen lock.');
   const policy=getPrivacyPolicy(),gallery=getGallery();
   row(card,'Privacy screen','Use the administrator default, or choose your own behavior.',select('Privacy screen',[['default','Use site default'],['on','Always on'],['off','Off']],p.privacyMode,v=>{saved(updatePrivacy(v));render();}));
   row(card,'Site default',policy.configured?'Set by an administrator.':'Enabled automatically unless the administrator changes it.',el('span',policy.enabled?'On':'Off','pref-pill'));
   const art=group(container,'Screen artwork','Use the site artwork or upload a private PNG saved to your account.');
   const preview=el('div',null,'pref-privacy-preview');
   const selected=gallery.personal||gallery.images.find(x=>x.id===gallery.selected);
   if(selected){const img=el('img');img.src=selected.url;img.alt=selected.name;preview.append(img);}
   else preview.append(el('span','Chroma','pref-preview-wordmark'));
   art.append(preview);
   const upload=el('input',null,'pref-png-input');upload.type='file';upload.accept='image/png,.png';upload.setAttribute('aria-label','Upload personal PNG');
   const pick=button(gallery.personal?'Replace PNG':'Upload PNG',()=>upload.click());const useDefault=button('Use site artwork',async()=>{if(!confirm('Remove your personal PNG and use the site artwork?'))return;useDefault.disabled=pick.disabled=true;try{await updatePersonalArtwork({action:'default'});render();status.textContent='Using site artwork.';}catch(e){status.textContent=e.message;status.classList.add('pref-warning');}finally{useDefault.disabled=pick.disabled=false;}});
   const controls=el('div',null,'pref-artwork-actions');controls.append(upload,pick);if(gallery.personal)controls.append(useDefault);
   row(art,gallery.personal?'Personal PNG':'Site artwork',gallery.personal?gallery.personal.name+' · Only visible to your account':'PNG only · Up to 1 MiB and 4096 × 4096 pixels.',controls);
   upload.onchange=async()=>{
    const file=upload.files?.[0];if(!file)return;
    pick.disabled=useDefault.disabled=true;status.classList.remove('pref-warning');status.textContent='Checking PNG…';
    try{
     if(file.size>1024*1024||!(/\.png$/i.test(file.name)||file.type==='image/png'))throw Error('Choose a PNG up to 1 MiB.');
     const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve('data:image/png;base64,'+String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Could not read PNG.'));reader.readAsDataURL(file);});
     const check=new Image();check.src=data;await check.decode();if(check.naturalWidth>4096||check.naturalHeight>4096)throw Error('Maximum image dimensions are 4096 × 4096.');
     status.textContent='Uploading PNG…';await updatePersonalArtwork({action:'upload',name:file.name,data});render();status.textContent='Personal artwork saved to your account.';
    }catch(e){status.textContent=e.message||'Could not upload PNG.';status.classList.add('pref-warning');}
    finally{pick.disabled=useDefault.disabled=false;upload.value='';}
   };
   if(user.role==='admin')row(art,'Global privacy defaults','Choose the default behavior and artwork for all accounts.',button('Admin settings',()=>openScene('admin')));
  }
  if(id==='chat'){const card=group(container,'Messaging','Set the community layout and how you send messages.');row(card,'Message density','Choose more spacing or a tighter message list.',select('Message density',[['comfortable','Comfortable'],['compact','Compact']],p.chatDensity,v=>change('chatDensity',v)));row(card,'Send behavior','On desktop, Enter can send or insert a newline. Touch devices use the send button.',select('Send behavior',[['enter','Enter to send'],['button','Send button only']],p.chatSend,v=>change('chatSend',v)));row(card,'Message style','Choose chat bubbles or a clean conversation timeline.',select('Message style',[['bubbles','Bubbles'],['timeline','Timeline']],p.chatStyle,v=>change('chatStyle',v)));row(card,'Chat & AI motion','Choose expressive, subtle or disabled animations.',select('Chat & AI motion',[['vivid','Vivid'],['subtle','Subtle'],['off','Off']],p.chatMotion,v=>change('chatMotion',v)));row(card,'Inbox notifications','Show in-app alerts for new mentions and announcements.',toggle('Inbox notifications',p.chatNotifications,v=>change('chatNotifications',v)));row(card,'Default channel','Open this channel when you enter Chat.',select('Default channel',[['general','# general'],['announcements','# announcements'],['help','# help'],['off-topic','# off-topic']],p.chatChannel,v=>change('chatChannel',v)));}
  if(id==='ai'){const card=group(container,'Assistant','Defaults for new AI views.');row(card,'Default reasoning mode','Choose how much reasoning Prism uses in new AI views.',select('Default reasoning mode',[['instant','Instant'],['smart','Smart'],['ultra','Ultra Smart']],p.aiMode,v=>change('aiMode',v)));row(card,'Web search by default','Enable web research when Tavily is configured.',toggle('Web search by default',p.aiSearch,v=>change('aiSearch',v)));const providers=group(container,'Provider status'),info=el('p','Checking connections…','pref-provider-info');providers.append(info);api('/api/ai/status').then(x=>{if(rev!==renderId||!info.isConnected)return;info.replaceChildren();for(const [name,ready] of [['NVIDIA AI',x.ai],['Tavily search',x.search]]){const line=el('div',null,'pref-provider-line');line.append(el('strong',name),el('span',ready?'Configured':'Not configured','pref-pill'+(ready?' ready':'')));info.append(line);}info.append(el('small','Model: '+x.model));}).catch(e=>{if(info.isConnected)info.textContent=e.message;});if(user.role==='admin')row(providers,'Manage API keys','Credentials are managed in the admin panel.',button('Open admin',()=>openScene('admin')));}
  if(id==='account'){const card=group(container,'Your account');row(card,'Username',user.username,el('span',user.role.replaceAll('_',' '),'pref-pill'));row(card,'Messaging & privacy','Manage who can message you and your online status.',button('Manage',()=>openScene('account')));row(card,'Account management','View account details or sign out.',button('Manage account',()=>openScene('account')));if(['admin','moderator','community_manager','account_manager'].includes(user.role))row(card,'Administration','Manage the tools available to your role.',button('Open admin',()=>openScene('admin')));}
  if(id==='about'){const card=group(container,'Chroma','A browser, AI workspace and community in one place.');row(card,'Release channel','Cloudflare staging',el('span','v1','pref-pill'));const reset=group(container,'Account preferences','Reset your synced settings. Your account, messages, API keys and browser history are not deleted.');row(reset,'Restore defaults','Resets appearance, search, community and AI preferences, engine and privacy screen.',button('Reset preferences',async()=>{if(!confirm('Reset preferences for your account?'))return;const results=await Promise.all([updatePreferences({...defaults,tabTitle:'Chroma',tabIcon:''}),updatePrivacy('default'),updateEngine('interstellar')]);render();saved(results.every(Boolean));},'pref-button danger'));}
 }
 function render(){const rev=++renderId;panel.replaceChildren();const query=search.value.trim().toLowerCase();for(const [id,b] of menu)b.setAttribute('aria-current',!query&&active===id?'page':'false');if(!query){drawSection(active,panel,rev);main.scrollTop=0;return;}
  let matches=0;for(const [id] of visibleSections){const wrapper=el('div',null,'pref-search-section');drawSection(id,wrapper,rev);let visible=0;for(const group of wrapper.querySelectorAll('.pref-group')){const rows=[...group.querySelectorAll('.pref-row')];const groupMatch=group.querySelector('.pref-group-heading').textContent.toLowerCase().includes(query);const sectionMatch=wrapper.querySelector('.pref-page-head').textContent.toLowerCase().includes(query);if(!groupMatch&&!sectionMatch){for(const r of rows)r.hidden=!r.textContent.toLowerCase().includes(query);if(rows.length&&!rows.some(r=>!r.hidden))group.hidden=true;if(!rows.length&&!group.textContent.toLowerCase().includes(query))group.hidden=true;}if(!group.hidden)visible++;}if(visible){matches+=visible;panel.append(wrapper);}}
  if(!matches)panel.append(el('p','No matching settings. Try a different search.','pref-empty'));
 }
 for(const [id,label,desc,name] of visibleSections){const b=button('',()=>{active=lastSection=id;search.value='';render();},'pref-nav-item');const copy=el('span');const title=el('strong',label);if(id==='ai')brandAI(title);copy.append(title,el('small',desc));b.append(icon(name),copy);menu.set(id,b);nav.append(b);}
 search.oninput=render;render();refreshGallery?.().then(()=>{if(root.isConnected&&active==='privacy'&&!search.value)render();}).catch(()=>{});
}
