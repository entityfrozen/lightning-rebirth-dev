// Device-local arcade preferences. No remote telemetry or game history sync.
const themes=['graphite','terminal','paper'];
const modes=['covers','list'];
const sorts=['library','title','recent'];
const multiplayer=new Set(['roblox','chess','connect4']);
const categories=['all','favorites','recent','multi','solo'];
export function normalizeArcadeState(raw,ids){
 const allowed=new Set(ids),clean=value=>[...new Set((Array.isArray(value)?value:[]).slice(0,40).filter(x=>allowed.has(x)))];
 return {favorites:clean(raw?.favorites),recent:clean(raw?.recent),theme:themes.includes(raw?.theme)?raw.theme:'graphite',view:modes.includes(raw?.view)?raw.view:'covers',sort:sorts.includes(raw?.sort)?raw.sort:'library',scanlines:raw?.scanlines===true};
}
export function arcadeSelection(games,state,category,query=''){
 const q=String(query).trim().toLowerCase();
 const results=games.filter(([id,name,desc])=>(!q||(name+' '+desc).toLowerCase().includes(q))&&(category==='favorites'?state.favorites.includes(id):category==='recent'?state.recent.includes(id):category==='multi'?multiplayer.has(id):category==='solo'?!multiplayer.has(id):true));
 if(state.sort==='title')results.sort((a,b)=>a[1].localeCompare(b[1]));
 if(state.sort==='recent'||category==='recent'){const rank=id=>{const i=state.recent.indexOf(id);return i<0?100:i;};results.sort((a,b)=>rank(a[0])-rank(b[0]));}
 return results;
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(label,action,cls)=>{const n=el('button',label,cls);n.type='button';n.onclick=action;return n;};
function art(id){const img=el('img');img.src='/assets/games/covers/'+id+'.svg';img.alt='';img.draggable=false;return img;}
export function mountArcadeLibrary(root,{games,account,onLaunch}){
 const ids=games.map(g=>g[0]),key='chroma.arcade.library.v2.'+account;
 let prefs=normalizeArcadeState(null,ids);
 try{prefs=normalizeArcadeState(JSON.parse(localStorage.getItem(key)||'null'),ids);}catch{}
 let category='all';
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}};
 const library=el('section',null,'arcade-library');
 const heading=el('header',null,'arcade-library-head'),brand=el('div');brand.append(el('p','C / PLAY','arcade-wordmark'),el('h1','Arcade'));
 const details=el('details',null,'arcade-display');details.append(el('summary','Appearance'));
 const options=el('div',null,'arcade-display-options');
 function selectField(label,values,current,change){const wrap=el('label'),select=el('select');wrap.append(el('span',label));for(const [id,name] of values){const o=el('option',name);o.value=id;select.append(o);}select.value=current;select.onchange=()=>change(select.value);wrap.append(select);return wrap;}
 const motion=el('label'),scan=el('input');scan.type='checkbox';scan.checked=prefs.scanlines;scan.onchange=()=>{prefs.scanlines=scan.checked;apply();save();};motion.append(scan,el('span','CRT scanlines'));
 options.append(selectField('Palette',[['graphite','Graphite'],['terminal','Terminal'],['paper','Warm paper']],prefs.theme,v=>{prefs.theme=v;apply();save();}),motion);details.append(options);heading.append(brand,details);
 const featured=el('section',null,'arcade-featured');
 function open(id){const g=games.find(item=>item[0]===id);if(!g)return;prefs.recent=[id,...prefs.recent.filter(x=>x!==id)].slice(0,ids.length);save();onLaunch(id,g[1]);}
 function drawFeature(){const id=prefs.recent[0]||'chess',g=games.find(x=>x[0]===id)||games[0];featured.replaceChildren();featured.dataset.game=g[0];const copy=el('div',null,'arcade-feature-copy');copy.append(el('span',prefs.recent.length?'LAST OPENED':'ON THE BOARD','arcade-kicker'),el('h2',g[1]),el('p',g[2]),btn(prefs.recent.length?'Open again →':'Play →',()=>open(g[0]),'arcade-feature-play'));const visual=el('div',null,'arcade-feature-art');visual.append(art(g[0]));featured.append(copy,visual);}
 const toolbar=el('div',null,'arcade-library-toolbar'),tabs=el('nav',null,'arcade-library-tabs');tabs.setAttribute('aria-label','Game library categories');
 const filters=new Map();
 for(const [id,label] of [['all','Library'],['favorites','★ Favorites'],['recent','Recent'],['multi','Multiplayer'],['solo','Solo']]){const tab=btn(label,()=>{category=id;draw();},'arcade-library-tab');filters.set(id,tab);tabs.append(tab);}
 const search=el('input');search.type='search';search.placeholder='Search library';search.setAttribute('aria-label','Search game library');search.oninput=()=>draw();
 const controls=el('div',null,'arcade-library-controls'),views=el('div',null,'arcade-view-toggle'),viewButtons=new Map();
 for(const [id,name] of [['covers','▦ Covers'],['list','☰ List']]){const v=btn(name,()=>{prefs.view=id;apply();save();draw();},'arcade-view-button');views.append(v);viewButtons.set(id,v);}
 controls.append(search,selectField('Sort',[['library','Default'],['title','A–Z'],['recent','Last opened']],prefs.sort,v=>{prefs.sort=v;save();draw();}),views);toolbar.append(tabs,controls);
 const count=el('p',null,'arcade-count'),grid=el('div',null,'arcade-cover-grid'),empty=el('p','', 'arcade-empty');empty.hidden=true;
 function apply(){library.dataset.palette=prefs.theme;library.dataset.view=prefs.view;library.dataset.scanlines=String(prefs.scanlines);for(const [id,v] of viewButtons)v.setAttribute('aria-pressed',String(id===prefs.view));}
 function draw(){
  for(const [id,tab] of filters)tab.setAttribute('aria-pressed',String(id===category));
  const list=arcadeSelection(games,prefs,category,search.value);
  count.textContent=list.length+' '+(list.length===1?'game':'games');grid.replaceChildren();
  empty.hidden=list.length>0;empty.textContent=category==='favorites'?'Star a game to keep it here.':category==='recent'?'Your opened games will show up here.':'No matching games.';
  for(const [id,title,desc] of list){
   const card=el('article',null,'arcade-cover');card.dataset.game=id;
   const launch=btn('',()=>open(id),'arcade-cover-launch');launch.setAttribute('aria-label','Open '+title);
   const cover=el('div',null,'arcade-cover-art');cover.append(art(id));
   const info=el('div',null,'arcade-cover-info'),titleLine=el('div',null,'arcade-cover-title');titleLine.append(el('strong',title),el('span','↗','arcade-cover-arrow'));info.append(titleLine,el('small',desc));
   launch.append(cover,info);const favorite=btn(prefs.favorites.includes(id)?'★':'☆',()=>{const active=prefs.favorites.includes(id);prefs.favorites=active?prefs.favorites.filter(x=>x!==id):[...prefs.favorites,id];save();draw();grid.querySelector('[data-game="'+id+'"] .arcade-star')?.focus();},'arcade-star');
   favorite.setAttribute('aria-label',(prefs.favorites.includes(id)?'Remove ':'Favorite ')+title);favorite.setAttribute('aria-pressed',String(prefs.favorites.includes(id)));
   card.append(launch,favorite);grid.append(card);
  }
 }
 library.append(heading,featured,toolbar,count,grid,empty);root.append(library);apply();drawFeature();draw();
 return ()=>library.remove();
}
