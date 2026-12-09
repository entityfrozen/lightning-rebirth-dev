// Bot-only admin controls. The engine never receives a position in which
// the side that just moved is still in check.
export function skipBotTurn(game){
 if(game.turn()!=='b'||game.isGameOver()||game.isCheck())return false;
 game.move('--');return true;
}
export function rewindBotTurn(game){
 if(!game.history().length)return false;
 game.undo();while(game.turn()!=='w'&&game.history().length)game.undo();return true;
}
export function weakestLegalMove(game){
 const values={p:1,n:3,b:3,r:5,q:9,k:0};
 const moves=game.moves({verbose:true});
 // Prefer moves that hang material, rather than deliberately taking our pieces.
 let worst=null,worstValue=Infinity;
 for(const m of moves){
  game.move(m);
  let value;try{
   value=game.isCheckmate()?10000:(values[m.captured]||0)-(game.isAttacked(m.to,'w')?(values[m.promotion||m.piece]||0)*2:0)+(m.promotion?8:0);
   if(game.isStalemate())value+=1;
  }finally{game.undo();}
  if(value<worstValue){worstValue=value;worst=m;}
 }
 return worst;
}
