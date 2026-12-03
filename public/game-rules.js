export function connectMove(board,column,player){
 if(!Number.isInteger(column)||column<0||column>6||![1,2].includes(player))return null;
 const next=board.slice();for(let r=5;r>=0;r--)if(!next[r*7+column]){next[r*7+column]=player;return next;}return null;
}
export function connectWinner(board){
 for(let r=0;r<6;r++)for(let c=0;c<7;c++){const p=board[r*7+c];if(!p)continue;for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){const rr=r+3*dr,cc=c+3*dc;if(rr>=0&&rr<6&&cc>=0&&cc<7&&[1,2,3].every(i=>board[(r+i*dr)*7+c+i*dc]===p))return p;}}
 return board.every(Boolean)?3:0;
}
export function slide2048(board,direction){
 const next=Array(16).fill(0);let score=0;
 for(let line=0;line<4;line++){const ids=Array.from({length:4},(_,i)=>direction==='left'?line*4+i:direction==='right'?line*4+3-i:direction==='up'?i*4+line:(3-i)*4+line);const tiles=ids.map(i=>board[i]).filter(Boolean),out=[];for(let i=0;i<tiles.length;i++){if(tiles[i]===tiles[i+1]){out.push(tiles[i]*2);score+=tiles[i]*2;i++;}else out.push(tiles[i]);}ids.forEach((id,i)=>next[id]=out[i]||0);}
 return {board:next,score,changed:next.some((x,i)=>x!==board[i])};
}
