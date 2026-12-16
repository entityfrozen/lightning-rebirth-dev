// Board-relative VFX. Only committed server/local rule events drive animation.
const themes={move:['#f1e8cf','MOVE'],capture:['#f9a56b','IMPACT'],summon:['#c5d6fb','SUMMON'],warp:['#aa8aff','WARP'],edit:['#c5d6fb','EDIT'],ice:['#a3efff','PERFECT FREEZE'],rail:['#ff527d','RAILGUN'],lightning:['#a9d1ff','CHAIN LIGHTNING'],gravity:['#c69cff','EVENT HORIZON'],fire:['#ff934c','DRAGONFIRE'],slam:['#ffcb75','COLOSSAL IMPACT'],wheel:['#ffe7a1','DIVINE WHEEL'],adapt:['#ffde75','ADAPTATION']};
const ns='http://www.w3.org/2000/svg';
function svg(tag,attrs){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
export function mountArmoryEffects(frame,board,side){
 const layer=document.createElement('div');layer.className='armory-fx';layer.setAttribute('aria-hidden','true');frame.append(layer);
 let timer=null,active=false;const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const xy=at=>{const i=side==='b'?63-at:at;return [12.5*(i%8+.5),12.5*(Math.floor(i/8)+.5)];};
 const valid=at=>Number.isInteger(at)&&at>=0&&at<64;
 function clear(){clearTimeout(timer);timer=null;active=false;layer.replaceChildren();board.classList.remove('armory-impact');for(const cell of board.querySelectorAll('[data-fx-hidden]'))delete cell.dataset.fxHidden;}
 function play(event){
  clear();if(!event||!Object.hasOwn(themes,event.kind)||!valid(event.to))return;
  const [color,label]=themes[event.kind],duration=reduced()?120: event.kind==='move'?220:720;
  active=true;const b=board.getBoundingClientRect(),f=frame.getBoundingClientRect();layer.style.left=(b.left-f.left)+'px';layer.style.top=(b.top-f.top)+'px';layer.style.width=b.width+'px';layer.style.height=b.height+'px';const root=svg('svg',{viewBox:'0 0 100 100',class:'armory-fx-svg',preserveAspectRatio:'none'});root.style.setProperty('--fx-color',color);layer.append(root);
  const [x,y]=xy(event.to),points=[...new Set([event.to,...(Array.isArray(event.targets)?event.targets:[])])].filter(valid).slice(0,16);
  const line=(a,b,bolt=false)=>{
   if(!valid(a)||!valid(b)||a===b)return;const [x1,y1]=xy(a),[x2,y2]=xy(b);
   const d=bolt?'M '+x1+' '+y1+' L '+(x1+(x2-x1)*.32+1.6)+' '+(y1+(y2-y1)*.32-1.1)+' L '+(x1+(x2-x1)*.63-1.4)+' '+(y1+(y2-y1)*.63+1.2)+' L '+x2+' '+y2:'M '+x1+' '+y1+' L '+x2+' '+y2;
   root.append(svg('path',{d,fill:'none',stroke:color,'stroke-width':event.kind==='rail'?1.7:.85,'stroke-linecap':'round','stroke-linejoin':'round',class:'armory-fx-beam'}),svg('path',{d,fill:'none',stroke:'#fff','stroke-width':.28,class:'armory-fx-beam-core'}));
  };
  function flyingPiece(from,to,piece,delay=0){
   if(reduced()||!valid(from)||!valid(to)||from===to||!piece||!['w','b'].includes(piece.side)||!['p','n','b','r','q','k','cross','giant','cirno','mahoraga','shard','dragon','railgun','storm','singularity'].includes(piece.type))return;
   const [sx,sy]=xy(from),[tx,ty]=xy(to),size=piece.type==='giant'?25:12.5,offset=piece.type==='giant'?(side==='b'?-6.25:6.25):0;
   const href=piece.type.length===1?'/assets/games/tournament/'+piece.side+piece.type.toUpperCase()+'.svg':'/assets/games/armory/'+piece.type+(piece.type==='cirno'?'-plush.png':'.svg');
   const image=svg('image',{href,x:tx-size/2+offset,y:ty-size/2+offset,width:size,height:size,class:'armory-fx-flying'});
   image.style.setProperty('--travel-x',(sx-tx)+'px');image.style.setProperty('--travel-y',(sy-ty)+'px');image.style.setProperty('--travel-delay',delay+'ms');
   image.style.setProperty('--travel-duration',(event.kind==='move'?180:360)+'ms');
   const target=board.querySelector('[data-at="'+(piece.type==='giant'&&side==='b'?to+9:to)+'"]');
   if(target){target.dataset.fxHidden='true';}
   root.append(image);
  }
  flyingPiece(event.from,event.to,event.actor);
  if(event.kind==='gravity')for(const m of (event.moves||[]).slice(0,16))flyingPiece(m.from,m.to,m,90);
  if(event.kind==='rail'){const end=(event.targets||[]).filter(valid).at(-1);if(valid(end))line(event.to,end);}
  else if(event.kind==='lightning'||event.kind==='gravity'){for(const m of (event.moves||[]).slice(0,16))line(m.from,m.to,event.kind==='lightning');}
  else if(valid(event.from)&&event.from!==event.to)line(event.from,event.to);
  for(const at of points){
   const [cx,cy]=xy(at);const ring=svg('circle',{cx,cy,r:4.6,fill:'none',stroke:color,'stroke-width':.9,class:'armory-fx-ring'});ring.style.transformOrigin=cx+'px '+cy+'px';root.append(ring);
   if(event.kind==='move')continue;
   if(event.kind==='ice'){for(let j=0;j<4;j++){const a=j*Math.PI/2;root.append(svg('path',{d:'M '+cx+' '+cy+' l '+Math.cos(a)*6+' '+Math.sin(a)*6,stroke:'#ddf9ff','stroke-width':.5,class:'armory-fx-beam',fill:'none'}));}}
   for(let i=0;i<8;i++){
    const a=i*Math.PI/4,dx=Math.cos(a)*6,dy=Math.sin(a)*6;
    const particle=svg('circle',{cx,cy,r:.5+(i%3)*.13,fill:color,class:'armory-fx-particle'});particle.style.setProperty('--dx',dx+'px');particle.style.setProperty('--dy',dy+'px');root.append(particle);
   }
  }
  if(!reduced()&&['rail','gravity','slam','fire','wheel'].includes(event.kind))board.classList.add('armory-impact');
  if(event.kind!=='move'&&event.kind!=='edit'){
   const caption=document.createElement('span');caption.className='armory-fx-caption';caption.textContent=label;caption.style.setProperty('--fx-color',color);layer.append(caption);
  }
  timer=setTimeout(()=>{clear();api.onDone?.();},duration);
 }
 const api={play,clear,busy:()=>active,onDone:null,dispose(){clear();layer.remove();}};
 return api;
}
