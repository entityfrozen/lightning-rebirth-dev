export const colors=["Red","Blue","Gold","Green"];
const vectors=[[-1,0],[0,1],[1,0],[0,-1]];
export const valid=(r,c)=>Number.isInteger(r)&&Number.isInteger(c)&&r>=0&&r<14&&c>=0&&c<14&&!((r<3||r>10)&&(c<3||c>10));
export function startQuad(mode='ffa',elimination='freeze'){
 const board=Array(196).fill(null);
 for(let p=0;p<4;p++)for(let i=0;i<8;i++){
  const back=[[13,3+i],[3+i,0],[0,3+i],[3+i,13]][p];
  const [dr,dc]=vectors[p];
  const order=p===0||p===1?'rnbqkbnr':'rnbkqbnr';
  board[back[0]*14+back[1]]={p,t:order[i]};
  board[(back[0]+dr)*14+back[1]+dc]={p,t:'p'};
 }
 return {board,turn:0,alive:[true,true,true,true],mode:mode==='teams'?'teams':'ffa',elimination:elimination==='remove'?'remove':'freeze',winner:null,ply:0,last:null};
}

export function quadTargets(state,from){
 if(state.winner!==null||!Number.isInteger(from)||from<0||from>=196)return [];
 const piece=state.board[from];if(!piece||piece.p!==state.turn||!state.alive[piece.p])return [];
 const r=Math.floor(from/14),c=from%14,p=piece.p,t=piece.t,out=[];
 const enemy=other=>other&&other.p!==p&&(state.mode!=='teams'||other.p%2!==p%2);
 function add(rr,cc,emptyOnly=false,captureOnly=false){
  if(!valid(rr,cc))return false;
  const index=rr*14+cc,other=state.board[index];
  if(other?(!emptyOnly&&enemy(other)):!captureOnly)out.push(index);
  return !other;
 }
 if(t==='p'){
  const [dr,dc]=vectors[p];
  if(add(r+dr,c+dc,true)&&[r===12,c===1,r===1,c===12][p])add(r+2*dr,c+2*dc,true);
  for(const s of [-1,1])add(r+dr+s*dc,c+dc+s*dr,false,true);
 }else if(t==='n'){
  for(const a of [-2,-1,1,2])for(const b of [-2,-1,1,2])if(Math.abs(a)!==Math.abs(b))add(r+a,c+b);
 }else {
  const dirs=t==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:t==='b'?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  for(const [dr,dc] of dirs)for(let i=1;i<14;i++){if(!add(r+i*dr,c+i*dc)||t==='k')break;}
 }
 return out;
}

function quadEliminate(state,p){
 state.alive[p]=false;
 if(state.elimination==='remove')state.board=state.board.map(x=>x?.p===p?null:x);
}

function quadAdvance(state){
 for(let i=0;i<4;i++){
  const active=state.alive.map((x,p)=>x?p:-1).filter(p=>p>=0);
  if(!active.length){state.winner=[];return state;}
  if(active.length===1||(state.mode==='teams'&&new Set(active.map(p=>p%2)).size===1)){state.winner=state.mode==='teams'?[active[0]%2,active[0]%2+2]:active;return state;}
  if(state.ply>=600){state.winner=[];return state;}
  do{state.turn=(state.turn+1)%4;}while(!state.alive[state.turn]);
  if(state.board.some((piece,i)=>piece?.p===state.turn&&quadTargets(state,i).length))return state;
  quadEliminate(state,state.turn);
 }
 state.winner=[];return state;
}

export function quadMove(state,move){
 if(!move||!Number.isInteger(move.from)||!Number.isInteger(move.to)||!quadTargets(state,move.from).includes(move.to)||!['q','r','b','n'].includes(move.promotion??'q'))return null;
 const next={...state,board:state.board.slice(),alive:state.alive.slice(),ply:state.ply+1,last:[move.from,move.to]};
 const piece=next.board[move.from],captured=next.board[move.to],r=Math.floor(move.to/14),c=move.to%14;
 next.board[move.from]=null;next.board[move.to]={...piece};
 if(piece.t==='p'&&[r<=6,c>=7,r>=7,c<=6][piece.p])next.board[move.to].t=move.promotion??'q';
 if(captured?.t==='k')quadEliminate(next,captured.p);
 return quadAdvance(next);
}

export function quadResign(state,p){
 if(state.winner!==null||!Number.isInteger(p)||!state.alive[p])return null;
 const next={...state,board:state.board.slice(),alive:state.alive.slice()};
 quadEliminate(next,p);
 if(p!==next.turn)next.turn=(next.turn+3)%4;
 return quadAdvance(next);
}
