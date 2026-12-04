// A small bounded search for casual offline games, not a rated chess engine.
const values={p:100,n:320,b:330,r:500,q:900,k:0};
export function chooseChessMove(game,budget=180){
 const deadline=performance.now()+Math.max(20,Math.min(500,budget)),color=game.turn(),sign=color==='w'?1:-1;
 const ordered=()=>game.moves({verbose:true}).sort((a,b)=>(values[b.captured]||0)-(values[a.captured]||0)+(b.promotion?800:0)-(a.promotion?800:0));
 function evaluate(){if(game.isCheckmate())return game.turn()===color?-100000:100000;if(game.isDraw())return 0;let total=0;for(const [r,row] of game.board().entries())for(const [c,p] of row.entries())if(p){const center=7-Math.abs(r-3.5)-Math.abs(c-3.5),bonus=p.type==='n'||p.type==='b'?center*5:p.type==='p'?center*2:0;total+=(p.color==='w'?1:-1)*(values[p.type]+bonus);}return total*sign;}
 let timedOut=false;
 function search(depth,alpha,beta){
  if(performance.now()>=deadline){timedOut=true;return 0;}
  if(depth===0||game.isGameOver())return evaluate();
  const max=game.turn()===color;let best=max?-Infinity:Infinity;
  for(const move of ordered()){
   game.move(move);let score;try{score=search(depth-1,alpha,beta);}finally{game.undo();}
   if(timedOut)return 0;
   if(max){best=Math.max(best,score);alpha=Math.max(alpha,best);}else{best=Math.min(best,score);beta=Math.min(beta,best);}if(beta<=alpha)break;
  }
  return best;
 }
 const moves=ordered();let chosen=moves[0]||null;
 for(let depth=1;depth<=3&&!timedOut;depth++){
  let best=-Infinity,candidate=chosen;
  for(const move of moves){game.move(move);let score;try{score=search(depth-1,-Infinity,Infinity);}finally{game.undo();}if(timedOut)break;if(score>best){best=score;candidate=move;}}
  if(!timedOut)chosen=candidate;
 }
 return chosen;
}
