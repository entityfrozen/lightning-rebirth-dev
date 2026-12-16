// The armory is deliberately independent of chess.js: fairy pieces do not
// fit standard FEN or standard check rules. Squares use normal a8 = 0 indexing.
export const catalog=[
 {id:'p',name:'Pawn',description:'One step forward; diagonal captures.',value:1},
 {id:'n',name:'Knight',description:'L-shaped jump.',value:3},
 {id:'b',name:'Bishop',description:'Diagonal slide.',value:3},
 {id:'r',name:'Rook',description:'Orthogonal slide.',value:5},
 {id:'q',name:'Queen',description:'Eight-direction slide.',value:9},
 {id:'cross',name:'Four-way king',description:'One square in any cardinal direction. Not royal.',value:4},
 {id:'giant',name:'Colossal knight',description:'A 2 × 2 knight. Jumps in an L and crushes enemies under all four tiles.',value:13},
 {id:'cirno',name:'Cirno Fumo',description:'Teleports anywhere and automatically summons up to two ice shards on landing. Can also summon manually.',value:20},
 {id:'mahoraga',name:'Mahoraga',description:'Queen + knight movement. Adapts to the first attacker type; immune to that type.',value:25},
 {id:'shard',name:'Ice shard',description:'One diagonal step, including captures.',value:2},
 {id:'dragon',name:'Dragon',description:'Rook movement plus knight jumps. Unleashes a fire burst on landing.',value:14},
 {id:'railgun',name:'Railgun',description:'Rook movement. After moving, fires a piercing beam through the next three squares, removing enemy non-royal pieces until blocked.',value:17},
 {id:'storm',name:'Thunder God',description:'Knight movement. Automatically chains lightning through up to two nearby enemy non-royal pieces.',value:16},
 {id:'singularity',name:'Singularity',description:'Bishop movement. On landing, pulls nearby enemies one square toward its center and crushes those already adjacent.',value:18}
];
const types=new Set([...catalog.map(p=>p.id),'k']);
const values=Object.fromEntries([...catalog.map(p=>[p.id,p.value]),['k',1000]]);
const orth=[[1,0],[-1,0],[0,1],[0,-1]],diag=[[1,1],[1,-1],[-1,1],[-1,-1]],all=[...orth,...diag],knight=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const inside=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
export const squareName=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8));
export const squareIndex=s=>/^[a-h][1-8]$/.test(s)?(8-Number(s[1]))*8+'abcdefgh'.indexOf(s[0]):-1;
export const title=t=>t==='k'?'King':catalog.find(p=>p.id===t)?.name||t;
export function footprint(type,at){
 if(!Number.isInteger(at)||at<0||at>63)return [];
 if(type!=='giant')return [at];
 return at%8<7&&at<56?[at,at+1,at+8,at+9]:[];
}
export function occupant(state,at){return state.pieces.find(p=>footprint(p.type,p.at).includes(at))||null;}
export function fromChess(game){
 const pieces=[];let id=0;
 for(const row of game.board())for(const p of row)if(p)pieces.push({id:++id,type:p.type,side:p.color,at:squareIndex(p.square),adapted:null});
 return {pieces,nextId:id+1,turn:game.turn(),winner:null,log:[]};
}
const clone=s=>({...s,pieces:s.pieces.map(p=>({...p})),log:[...s.log]});
// Each committed action carries a bounded, deterministic visual event. Clients
// play the event; they never infer captures or modify game state from animation.
function effect(s,kind,from,to,targets=[],moves=[],actor=null){s.fx={serial:(Number.isSafeInteger(s.fx?.serial)?s.fx.serial:0)+1,kind,from,to,targets:targets.slice(0,16),moves:moves.slice(0,16),actor};}
function record(s,text){s.log.push(text);if(s.log.length>80)s.log.shift();}
function result(s,text){return {state:s,text};}
// Board editing is an explicit administrator override, not a legal chess
// move. The caller must authorize it; normal players only use applyMove.
function settle(s){
 const white=s.pieces.some(p=>p.type==='k'&&p.side==='w'),black=s.pieces.some(p=>p.type==='k'&&p.side==='b');
 if(!white||!black)s.winner=white?'w':black?'b':'draw';
}
function finishTurn(s,side){
 s.turn=side==='w'?'b':'w';
 if(!s.winner&&s.frozen===s.turn){s.turn=side;record(s,'Frozen side skipped');}
}
export function ownerEdit(state,input,ownerSide='w'){
 if(!input||!['w','b'].includes(ownerSide))return null;
 const s=clone(state),op=input.op,side=input.side,at=input.at,enemy=ownerSide==='w'?'b':'w';
 const target=s.pieces.find(p=>p.id===input.id);
 let text='';
 if(op==='spawn'){
  if(!types.has(input.type)||!['w','b'].includes(side)||input.type==='k')return null;
  const tiles=footprint(input.type,at);if(!tiles.length)return null;
  const victims=new Set(tiles.map(i=>occupant(s,i)?.id).filter(id=>id!==undefined));
  if(victims.size&&!input.replace)return null;
  s.pieces=s.pieces.filter(p=>!victims.has(p.id));
  s.pieces.push({id:s.nextId++,type:input.type==='p'&&[0,7].includes(Math.floor(at/8))?'q':input.type,side,at,adapted:null});
  text=title(input.type)+' placed on '+squareName(at);
 }else if(op==='delete'){
  if(!target)return null;s.pieces=s.pieces.filter(p=>p.id!==target.id);text=title(target.type)+' deleted';
 }else if(op==='relocate'){
  if(!target||at===target.at)return null;const tiles=footprint(target.type,at);if(!tiles.length)return null;
  const victims=new Set(tiles.map(i=>occupant(s,i)?.id).filter(id=>id!==undefined&&id!==target.id));
  if(victims.size&&!input.replace)return null;
  s.pieces=s.pieces.filter(p=>!victims.has(p.id));target.at=at;if(target.type==='p'&&[0,7].includes(Math.floor(at/8)))target.type='q';
  text=title(target.type)+' relocated to '+squareName(at);
 }else if(op==='convert'){
  if(!target||target.type==='k')return null;target.side=target.side==='w'?'b':'w';text=title(target.type)+' converted';
 }else if(op==='turn'){
  if(!['w','b'].includes(side))return null;s.turn=side;if(s.frozen===side)s.frozen=null;text=(side==='w'?'White':'Black')+' to move';
 }else if(op==='freeze'){
  s.frozen=s.frozen===enemy?null:enemy;if(s.frozen===s.turn)s.turn=ownerSide;text=s.frozen?'Opponent frozen':'Opponent released';
 }else if(op==='purge'){
  s.pieces=s.pieces.filter(p=>p.side!==enemy||p.type==='k');text='Opponent army removed';
 }else if(op==='win'){
  s.winner=ownerSide;text='Admin declared victory';
 }else if(op==='reset'){
  return null;
 }else return null;
 settle(s);effect(s,op==='spawn'?'summon':op==='relocate'?'warp':'edit',target?.at??at,Number.isInteger(at)?at:target?.at??-1);record(s,text);return result(s,text);
}
export function summon(state,type,side,at){
 if(!types.has(type)||type==='k'||!['w','b'].includes(side))return null;
 const tiles=footprint(type,at);
 if(!tiles.length||tiles.some(i=>occupant(state,i))||(type==='p'&&[0,7].includes(Math.floor(at/8))))return null;
 const s=clone(state);s.pieces.push({id:s.nextId++,type,side,at,adapted:null});
 const text=title(type)+' summoned at '+squareName(at);record(s,text);return result(s,text);
}
export function removePiece(state,id){
 const p=state.pieces.find(p=>p.id===id);if(!p||p.type==='k')return null;
 const s=clone(state);s.pieces=s.pieces.filter(x=>x.id!==id);
 const text=title(p.type)+' removed';record(s,text);return result(s,text);
}
export function teleport(state,id,at){
 const p=state.pieces.find(p=>p.id===id),tiles=p?footprint(p.type,at):[];
 if(!p||!tiles.length||at===p.at||tiles.some(i=>{const other=occupant(state,i);return other&&other.id!==id;}))return null;
 const s=clone(state),q=s.pieces.find(x=>x.id===id);q.at=at;if(q.type==='p'&&[0,7].includes(Math.floor(at/8)))q.type='q';
 const text=title(q.type)+' teleported to '+squareName(at);record(s,text);return result(s,text);
}
export function changeSide(state,id){
 const p=state.pieces.find(p=>p.id===id);if(!p||p.type==='k')return null;
 const s=clone(state),q=s.pieces.find(p=>p.id===id);q.side=q.side==='w'?'b':'w';
 const text=title(q.type)+' switched sides';record(s,text);return result(s,text);
}
export function moveTargets(state,p){
 if(!p||!state.pieces.some(q=>q.id===p.id))return [];
 const r=Math.floor(p.at/8),c=p.at%8,out=new Set();
 const landing=(nr,nc)=>{
  if(!inside(nr,nc))return false;
  const at=nr*8+nc,tiles=footprint(p.type,at);
  if(!tiles.length)return false;
  const others=tiles.map(i=>occupant(state,i)).filter(q=>q&&q.id!==p.id);
  if(others.some(q=>q.side===p.side))return false;
  out.add(at);return !others.length;
 };
 const step=dirs=>{for(const [dr,dc] of dirs)landing(r+dr,c+dc);};
 const slide=dirs=>{for(const [dr,dc] of dirs)for(let i=1;i<8;i++)if(!landing(r+dr*i,c+dc*i))break;};
 switch(p.type){
  case 'p':{const d=p.side==='w'?-1:1;
   if(inside(r+d,c)&&!occupant(state,(r+d)*8+c)){landing(r+d,c);if(r===(p.side==='w'?6:1)&&!occupant(state,(r+2*d)*8+c))landing(r+2*d,c);}
   for(const dc of [-1,1])if(inside(r+d,c+dc)&&occupant(state,(r+d)*8+c+dc)?.side!==p.side&&occupant(state,(r+d)*8+c+dc))landing(r+d,c+dc);
   break;}
  case 'n':case 'giant':step(knight);break;
  case 'b':slide(diag);break;
  case 'r':slide(orth);break;
  case 'q':slide(all);break;
  case 'k':step(all);break;
  case 'cross':step(orth);break;
  case 'shard':step(diag);break;
  case 'dragon':slide(orth);step(knight);break;
  case 'railgun':slide(orth);break;
  case 'storm':step(knight);break;
  case 'singularity':slide(diag);break;
  case 'mahoraga':slide(all);step(knight);break;
  case 'cirno':for(let i=0;i<64;i++)if(i!==p.at)landing(Math.floor(i/8),i%8);break;
 }
 out.delete(p.at);return [...out];
}
export function legalMoves(state,side=state.turn){
 if(state.winner)return [];
 return state.pieces.filter(p=>p.side===side).flatMap(p=>moveTargets(state,p).map(to=>({id:p.id,from:p.at,to})));
}
const distance=(a,b)=>Math.max(Math.abs(Math.floor(a/8)-Math.floor(b/8)),Math.abs(a%8-b%8));
function nearby(state,at,radius,side){
 return state.pieces.filter(p=>p.side!==side&&p.type!=='k'&&p.type!=='mahoraga'&&distance(p.at,at)<=radius).sort((a,b)=>distance(a.at,at)-distance(b.at,at)||a.at-b.at||a.id-b.id);
}
function shards(s,p){
 const r=Math.floor(p.at/8),c=p.at%8,created=[];
 for(const [dr,dc] of all){
  if(created.length===2)break;
  const nr=r+dr,nc=c+dc,at=nr*8+nc;
  if(inside(nr,nc)&&!occupant(s,at)){s.pieces.push({id:s.nextId++,type:'shard',side:p.side,at,adapted:null});created.push(at);}
 }
 return created;
}
function autoAbility(s,p,from){
 const targets=[],moves=[],removed=new Set();
 let kind='move',text='';
 const strike=q=>{if(q&&q.side!==p.side&&q.type!=='k'&&q.type!=='mahoraga'&&!removed.has(q.id)){removed.add(q.id);targets.push(q.at);return true;}return false;};
 if(p.type==='cirno'){
  kind='ice';targets.push(...shards(s,p));text=targets.length?' · '+targets.length+' ice shards materialized':'';
 }else if(p.type==='railgun'){
  kind='rail';const dr=Math.sign(Math.floor(p.at/8)-Math.floor(from/8)),dc=Math.sign(p.at%8-from%8);
  for(let i=1;i<=3;i++){
   const r=Math.floor(p.at/8)+dr*i,c=p.at%8+dc*i;
   if(!inside(r,c))break;
   const at=r*8+c,q=occupant(s,at);
   if(q&&(q.side===p.side||q.type==='k'||q.type==='mahoraga'))break;
   if(q)strike(q);
   if(!targets.includes(at))targets.push(at);
  }
  text=' · Railgun fired'+(removed.size?' ('+removed.size+' additional captures)':'');
 }else if(p.type==='storm'){
  kind='lightning';let at=p.at;
  for(let i=0;i<2;i++){const q=nearby(s,at,2,p.side).find(q=>!removed.has(q.id));if(!q)break;strike(q);moves.push({from:at,to:q.at});at=q.at;}
  text=removed.size?' · Chain lightning struck '+removed.size:' · Lightning discharge';
 }else if(p.type==='singularity'){
  kind='gravity';
  for(const q of nearby(s,p.at,2,p.side)){
   if(distance(q.at,p.at)===1){strike(q);continue;}
   if(q.type==='giant')continue;
   const nr=Math.floor(q.at/8)+Math.sign(Math.floor(p.at/8)-Math.floor(q.at/8)),nc=q.at%8+Math.sign(p.at%8-q.at%8),to=nr*8+nc;
   if(!inside(nr,nc))continue;const blocked=occupant(s,to);if(blocked&&!removed.has(blocked.id))continue;
   moves.push({from:q.at,to,type:q.type,side:q.side});q.at=to;if(q.type==='p'&&[0,7].includes(nr))q.type='q';targets.push(to);
  }
  text=' · Gravity collapse'+(moves.length?' · '+moves.length+' pulled':'')+(removed.size?' · '+removed.size+' crushed':'');
 }else if(p.type==='dragon'){
  kind='fire';const q=nearby(s,p.at,1,p.side)[0];if(q)strike(q);text=q?' · Dragonfire struck '+title(q.type):' · Dragonfire';
 }else if(p.type==='giant')kind='slam';
 else if(p.type==='mahoraga')kind='wheel';
 if(removed.size)s.pieces=s.pieces.filter(q=>!removed.has(q.id));
 return {kind,targets,moves,text};
}
export function applyMove(state,id,to){
 if(state.winner)return null;
 const p=state.pieces.find(x=>x.id===id);
 if(!p||p.side!==state.turn||!moveTargets(state,p).includes(to))return null;
 const s=clone(state),piece=s.pieces.find(x=>x.id===id),victims=[...new Set(footprint(piece.type,to).map(i=>occupant(s,i)).filter(q=>q&&q.id!==id))];
 const guard=victims.find(q=>q.type==='mahoraga'&&(q.adapted===null||q.adapted===piece.type));
 let text;
 if(guard){
  const first=guard.adapted===null;guard.adapted=piece.type;
  text=first?'Mahoraga adapted to '+title(piece.type):'Mahoraga resisted '+title(piece.type);effect(s,'adapt',p.at,to,[guard.at]);
 }else{
  const captured=new Set(victims.map(q=>q.id));s.pieces=s.pieces.filter(q=>!captured.has(q.id));
  piece.at=to;if(piece.type==='p'&&[0,7].includes(Math.floor(to/8)))piece.type='q';
  if(victims.some(q=>q.type==='k'))s.winner=piece.side;
  text=title(p.type)+' '+squareName(p.at)+' → '+squareName(to)+(victims.length?' · captured '+victims.map(q=>title(q.type)).join(', '):'');
  const auto=s.winner?{kind:'capture',targets:[],moves:[],text:''}:autoAbility(s,piece,p.at);
  text+=auto.text;effect(s,auto.kind==='move'&&victims.length?'capture':auto.kind,p.at,to,[...victims.map(q=>q.at),...auto.targets],auto.moves,{type:piece.type,side:piece.side});
 }
 finishTurn(s,state.turn);record(s,text);return result(s,text);
}
export function special(state,id){
 if(state.winner)return null;
 const p=state.pieces.find(p=>p.id===id);if(!p||p.side!==state.turn)return null;
 const s=clone(state),q=s.pieces.find(x=>x.id===id);
 let text;
 if(p.type==='cirno'){
  const created=shards(s,q),count=created.length;
  if(!count)return null;text='Cirno summoned '+count+' ice shard'+(count===1?'':'s');effect(s,'ice',p.at,p.at,created);
 }else if(p.type==='mahoraga'){
  const r=Math.floor(p.at/8),c=p.at%8,ids=new Set();
  for(const [dr,dc] of all){if(!inside(r+dr,c+dc))continue;const enemy=occupant(s,(r+dr)*8+c+dc);if(enemy&&enemy.side!==p.side&&enemy.type!=='k'&&enemy.type!=='mahoraga')ids.add(enemy.id);}
  if(!ids.size&&q.adapted===null)return null;effect(s,'wheel',p.at,p.at,s.pieces.filter(x=>ids.has(x.id)).map(x=>x.at));s.pieces=s.pieces.filter(x=>!ids.has(x.id));q.adapted=null;text='Wheel strike · '+ids.size+' enemies removed; adaptation reset';
 }else return null;
 finishTurn(s,state.turn);record(s,text);return result(s,text);
}
export function pass(state){
 if(state.winner)return state;const s=clone(state);s.turn=s.turn==='w'?'b':'w';record(s,'Turn skipped');return s;
}
export function chooseVariantMove(state,rating=1500){
 const moves=legalMoves(state);if(!moves.length)return null;
 const scored=moves.map(m=>{
  const p=state.pieces.find(q=>q.id===m.id),victims=[...new Set(footprint(p.type,m.to).map(i=>occupant(state,i)).filter(q=>q&&q.id!==p.id))];
  const blocked=victims.some(q=>q.type==='mahoraga'&&(q.adapted===null||q.adapted===p.type));
  const capture=blocked?0:victims.reduce((sum,q)=>sum+(values[q.type]||0),0);
  const center=7-Math.abs(Math.floor(m.to/8)-3.5)-Math.abs(m.to%8-3.5);
  return {...m,score:capture*2+center*.07+Math.random()*.03};
 }).sort((a,b)=>b.score-a.score);
 if(rating<500)return scored[Math.round((scored.length-1)*(1-rating/550))];
 // Bound tactical lookahead when the owner fills the board with teleporters.
 const shortlist=scored.slice(0,24);
 for(const m of shortlist){
  const after=applyMove(state,m.id,m.to).state;if(after.winner){m.score+=10000;continue;}
  const remaining=new Set(after.pieces.map(p=>p.id));const gain=state.pieces.filter(p=>p.side!==state.turn&&!remaining.has(p.id)).reduce((n,p)=>n+(values[p.type]||0),0);m.score+=gain*.9;
  const piece=after.pieces.find(p=>p.id===m.id),tiles=footprint(piece.type,piece.at);
  const threatened=after.pieces.some(p=>p.side===after.turn&&moveTargets(after,p).some(to=>footprint(p.type,to).some(i=>tiles.includes(i))));
  if(threatened)m.score-=(values[piece.type]||0)*.6;
 }
 return shortlist.sort((a,b)=>b.score-a.score)[0];
}
// A standard proxy is only an aid to ordinary moves, never the fairy-rule
// authority. Nonstandard footprints get mapped onto occupied proxy squares.
export function proxyFen(state){
 const proxy={cross:'r',giant:'n',cirno:'q',mahoraga:'q',shard:'b',dragon:'r',railgun:'r',storm:'n',singularity:'b'};
 const rows=[];for(let r=0;r<8;r++){let row='',empty=0;for(let c=0;c<8;c++){const p=occupant(state,r*8+c);if(!p){empty++;continue;}if(empty){row+=empty;empty=0;}
  let type=proxy[p.type]||p.type;if(type==='p'&&(r===0||r===7))type='q';row+=p.side==='w'?type.toUpperCase():type;
 }if(empty)row+=empty;rows.push(row);}
 return rows.join('/')+' '+state.turn+' - - 0 1';
}
