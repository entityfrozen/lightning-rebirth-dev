// Official Web Play handoff. Roblox owns login, eligibility and game joining.
export const ROBLOX_HOME='https://www.roblox.com/';
export const ROBLOX_DISCOVER='https://www.roblox.com/discover';
export const ROBLOX_HELP='https://en.help.roblox.com/hc/en-us/articles/56268653893524-Play-Roblox-in-Your-Web-Browser-Web-Play-Beta';
const placeId=/^[1-9][0-9]{0,18}$/;
export function experienceUrl(value){
 const text=String(value??'').trim();
 if(placeId.test(text))return ROBLOX_HOME+'games/'+text;
 if(text.length>1024)return null;
 try{
  const u=new URL(text);
  if(u.protocol!=='https:'||!['www.roblox.com','roblox.com'].includes(u.hostname)||u.port||u.username||u.password||u.search||u.hash)return null;
  const match=/^\/games\/([1-9][0-9]{0,18})(?:\/[^/]+)?\/?$/.exec(u.pathname);
  return match?ROBLOX_HOME+'games/'+match[1]:null;
 }catch{return null;}
}
export function isOfficialRobloxLaunch(url){
 return typeof url==='string'&&(url===ROBLOX_HOME||url===ROBLOX_DISCOVER||url===ROBLOX_HELP||experienceUrl(url)===url);
}
export function normalizeRobloxLibrary(raw){
 const clean=items=>[...new Set((Array.isArray(items)?items:[]).slice(0,100).map(experienceUrl).filter(Boolean))].slice(0,24);
 return {favorites:clean(raw?.favorites),recent:clean(raw?.recent)};
}
export async function webPlayCapabilities(env=globalThis){
 const wasm=env.WebAssembly,nav=env.navigator||{},doc=env.document;
 let gl='Unavailable';try{const canvas=doc?.createElement?.('canvas');const context=canvas?.getContext('webgl2');if(context){gl='Available';context.getExtension('WEBGL_lose_context')?.loseContext();}}catch{}
 let gpu='Unavailable';
 if(nav.gpu){try{gpu=await nav.gpu.requestAdapter()?'Available':'No adapter found';}catch{gpu='Adapter check failed';}}
 return [
  ['WebAssembly',typeof wasm?.instantiate==='function'?'Available':'Unavailable'],
  ['Promise integration (JSPI)',typeof wasm?.promising==='function'&&typeof wasm?.Suspending==='function'?'Available':'Unavailable'],
  ['WebGL 2',gl],
  ['WebGPU (informational)',gpu],
  ['Workers',typeof env.Worker==='function'?'Available':'Unavailable'],
  ['Pointer lock',typeof doc?.documentElement?.requestPointerLock==='function'?'Available':'Unavailable']
 ];
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(label,click,cls='apps-button')=>{const b=el('button',label,cls);b.type='button';b.onclick=click;return b;};
function officialLink(url,label,cls='apps-button'){
 if(!isOfficialRobloxLaunch(url))throw Error('Invalid official Roblox link');
 const a=el('a',label,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.dataset.robloxLaunch='official';return a;
}
export function mountRoblox(root,{account,onBack}={}){
 const key='chroma.roblox.library.v1.'+String(account||'local');
 let library=normalizeRobloxLibrary(null),disposed=false,checking=false,refreshTimer;
 try{library=normalizeRobloxLibrary(JSON.parse(localStorage.getItem(key)||'null'));}catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(library));}catch{}};
 const section=el('section',null,'roblox-hub'),head=el('header',null,'roblox-hub-head');
 head.append(button('‹ Apps',()=>onBack?.()),el('span','ROBLOX / WEB PLAY','roblox-hub-eyebrow'),el('span','Official beta','roblox-hub-beta'));
 const hero=el('div',null,'roblox-hub-hero'),mark=el('div',null,'roblox-hub-mark');mark.setAttribute('aria-hidden','true');
 const heroText=el('div');heroText.append(el('p','CHROMA ARCADE / ROBLOX','roblox-hub-eyebrow'),el('h1','Your next experience.'),el('p','Launch Roblox’s official browser player in a new Chrome tab. No separate game installation is needed when Web Play is available.'));
 const heroLinks=el('div',null,'roblox-hub-actions');
 heroLinks.append(officialLink(ROBLOX_HOME,'Open Roblox ↗','roblox-hub-primary'),officialLink(ROBLOX_DISCOVER,'Discover experiences ↗'));
 heroText.append(heroLinks);hero.append(mark,heroText);
 const launch=el('section',null,'roblox-hub-panel'),form=el('form',null,'roblox-launch-form'),input=el('input'),notice=el('p','','roblox-hub-notice');
 input.type='text';input.maxLength=1024;input.placeholder='Roblox game link or place ID';input.setAttribute('aria-label','Roblox game link or place ID');input.autocomplete='off';input.spellcheck=false;
 const open=officialLink(ROBLOX_HOME,'Open experience ↗','roblox-hub-primary'),favorite=button('Save',()=>{const url=experienceUrl(input.value);if(!url)return;library.favorites=[url,...library.favorites.filter(x=>x!==url)].slice(0,24);save();renderLibrary();notice.textContent='Saved on this device.';});
 open.hidden=true;favorite.disabled=true;notice.setAttribute('role','status');
 const instructions=el('p','Sign in on Roblox, then choose Play in browser on the experience page. Roblox opens the game itself. Only public experience links are supported.');
 function validate(){const url=experienceUrl(input.value);open.hidden=!url;favorite.disabled=!url;if(url)open.href=url;notice.textContent=input.value.trim()&&!url?'Enter a public Roblox experience URL without a query string, or a numeric place ID.':'';}
 function record(url){library.recent=[url,...library.recent.filter(x=>x!==url)].slice(0,24);save();clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(!disposed)renderLibrary();},0);}
 open.onclick=()=>{const url=experienceUrl(input.value);if(url)record(url);};
 input.oninput=validate;
 form.onsubmit=e=>{e.preventDefault();validate();if(!open.hidden)open.focus();};
 form.append(input,open,favorite);launch.append(el('h2','Open an experience'),instructions,form,notice);
 const saved=el('section',null,'roblox-hub-panel'),favorites=el('div',null,'roblox-hub-library'),recent=el('div',null,'roblox-hub-library');
 saved.append(el('h2','Your library'),el('p','Local bookmarks and recently opened experience pages. This is not your Roblox account history.'),el('h3','Saved experiences'),favorites,el('h3','Recently opened'),recent);
 function renderLibrary(){
  const render=(target,items,kind)=>{
   target.replaceChildren();
   if(!items.length){target.append(el('p',kind==='favorites'?'No saved experiences yet.':'No recently opened experiences.','roblox-hub-empty'));return;}
   for(const url of items){
    const row=el('div',null,'roblox-hub-row'),link=officialLink(url,'Experience '+url.split('/').at(-1)+' ↗','roblox-hub-game');
    link.onclick=()=>record(url);
    row.append(link,button('Remove',()=>{library[kind]=library[kind].filter(x=>x!==url);save();renderLibrary();}));
    target.append(row);
   }
  };
  render(favorites,library.favorites,'favorites');render(recent,library.recent,'recent');
 }
 const diagnostics=el('section',null,'roblox-hub-panel'),diagHead=el('div',null,'roblox-hub-diaghead'),diag=el('div',null,'roblox-hub-checks');
 const check=button('Check browser',async()=>{
  if(checking)return;checking=true;check.disabled=true;diag.textContent='Checking local browser features…';
  try{const results=await webPlayCapabilities();if(disposed)return;diag.replaceChildren();for(const [name,value] of results){const row=el('div',null,'roblox-hub-check');row.append(el('span',name),el('strong',value));diag.append(row);}}
  catch{if(!disposed)diag.textContent='Some browser features could not be checked.';}
  finally{checking=false;check.disabled=false;}
 });
 diagHead.append(el('h2','Browser compatibility'),check);
 diagnostics.append(diagHead,el('p','These checks describe this browser, not Roblox eligibility. Web Play requires current Chrome on eligible Windows, Mac or Android devices. WebGPU is informational, not a requirement check.'),diag,officialLink(ROBLOX_HELP,'Official requirements and known issues ↗','roblox-hub-help'));
 const columns=el('div',null,'roblox-hub-columns'),main=el('div',null,'roblox-hub-main');main.append(launch,saved);columns.append(main,diagnostics);
 section.append(head,hero,columns);root.append(section);renderLibrary();return ()=>{disposed=true;clearTimeout(refreshTimer);section.remove();};
}
