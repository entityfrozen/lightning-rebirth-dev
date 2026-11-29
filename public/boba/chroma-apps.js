import {esc} from './common.js';

const services={
 music:[['Spotify','https://open.spotify.com/'],['YouTube Music','https://music.youtube.com/'],['SoundCloud','https://soundcloud.com/']],
 movies:[['YouTube','https://www.youtube.com/'],['Tubi','https://tubitv.com/'],['Plex','https://watch.plex.tv/']],
 roblox:[['Discover Roblox','https://www.roblox.com/discover']]
};

export function mountMedia(root,id){
 const label=id[0].toUpperCase()+id.slice(1);
 root.innerHTML=`<section class="chroma-app"><header><h1>${label}</h1><p>Open an official service in a new tab.</p></header><div class="chroma-app-grid">${services[id].map(([name,url])=>`<a class="chroma-app-card" href="${url}" target="_blank" rel="noopener noreferrer"><strong>${esc(name)}</strong><small>Open website ↗</small></a>`).join('')}</div></section>`;
}

export function mountGames(root){
 root.innerHTML=`<section class="chroma-app"><header><h1>Games</h1><p>Browse available titles from the existing library.</p></header><div class="chroma-game-tools"><input type="search" placeholder="Search games" aria-label="Search games"><button type="button" data-refresh>Refresh</button></div><p data-status role="status"></p><div class="chroma-app-grid" data-grid></div><button data-more type="button" hidden>Load more</button><section data-selection hidden></section></section>`;
 const field=root.querySelector('input'),grid=root.querySelector('[data-grid]'),status=root.querySelector('[data-status]'),more=root.querySelector('[data-more]'),selection=root.querySelector('[data-selection]');
 let games=[],limit=60,loaded=false,loading=false;
 function paint(){
  const q=field.value.trim().toLowerCase();
  const filtered=games.filter(game=>game.name.toLowerCase().includes(q));
  grid.replaceChildren();
  for(const game of filtered.slice(0,limit)){
   const card=document.createElement('button');card.className='chroma-app-card';card.type='button';
   const title=document.createElement('strong');title.textContent=game.name;card.append(title);
   const subtitle=document.createElement('small');subtitle.textContent=game.sources.map(source=>source.name).join(' · ');card.append(subtitle);
   card.onclick=()=>choose(game);grid.append(card);
  }
  more.hidden=filtered.length<=limit;
  if(loaded)status.textContent=filtered.length.toLocaleString()+' games';
 }
 async function choose(game){
  selection.hidden=false;selection.replaceChildren();
  const title=document.createElement('h2');title.textContent=game.name;selection.append(title);
  for(const [index,source] of game.sources.entries()){
   const button=document.createElement('button');button.type='button';button.textContent='Get link — '+source.name;selection.append(button);
   button.onclick=async()=>{
    button.disabled=true;
    try{
     const response=await fetch('/api/games/resolve?id='+encodeURIComponent(game.id)+'&source='+index,{credentials:'same-origin',cache:'no-store'});
     if(!response.ok)throw Error('Source unavailable');
     const data=await response.json(),url=new URL(data.url);
     if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid game URL');
     const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Play on '+source.name+' ↗';button.replaceWith(link);
    }catch(error){button.textContent='Retry — '+source.name;status.textContent=error.message;}
    finally{button.disabled=false;}
   };
  }
  selection.scrollIntoView({block:'nearest'});
 }
 async function load(){
  if(loading)return;loading=true;status.textContent='Loading games…';
  try{
   const response=await fetch('/api/games/catalog',{credentials:'same-origin',cache:'no-store'});
   if(!response.ok)throw Error('Game catalog unavailable');
   const data=await response.json();
   games=(Array.isArray(data.games)?data.games:[]).filter(game=>typeof game.name==='string'&&Array.isArray(game.sources));
   loaded=true;paint();
   if(data.unavailable?.length)status.textContent+=' · Some sources are unavailable';
  }catch(error){status.textContent=error.message+' — use Refresh to retry.';}
  finally{loading=false;}
 }
 field.oninput=()=>{limit=60;paint()};
 more.onclick=()=>{limit+=60;paint()};
 root.querySelector('[data-refresh]').onclick=load;
 return ()=>{if(!loaded)void load();};
}
