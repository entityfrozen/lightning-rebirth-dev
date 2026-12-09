// Stockfish 19. Each search owns its worker, so canceled jobs cannot leak
// a stale bestmove into another match.
export const chessBots=[
 {id:'jordan',name:'Jordan',elo:1,tag:'Professional blunderer',icon:'♙'},
 {id:'raheem',name:'Raheem',elo:150,tag:'Still learning the rules',icon:'♘'},
 {id:'micheal',name:'Micheal',elo:300,tag:'Occasional tactical genius',icon:'♗'},
 {id:'amare',name:'Amare',elo:25000,tag:'Final boss · maximum strength',icon:'♛'},
 {id:'stockfish',name:'Stockfish',elo:1500,tag:'Choose your difficulty',icon:'♜'}
];
export const uciMove=m=>m.from+m.to+(m.promotion||'');
export function classifyMove(loss,best=false){
 if(best)return {name:'Best',symbol:'★',tone:'best'};
 if(loss<=15)return {name:'Excellent',symbol:'!',tone:'excellent'};
 if(loss<=40)return {name:'Good',symbol:'✓',tone:'good'};
 if(loss<=95)return {name:'Inaccuracy',symbol:'?!',tone:'inaccuracy'};
 if(loss<=200)return {name:'Mistake',symbol:'?',tone:'mistake'};
 return {name:'Blunder',symbol:'??',tone:'blunder'};
}
export function scoreValue(type,n){return type==='mate'?(n===0?-100000:Math.sign(n)*(100000-Math.min(999,Math.abs(n))*100)):n;}
export function parseEngineInfo(line){
 const match=/\bdepth (\d+).*?\bscore (cp|mate) (-?\d+)/.exec(line),pv=/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)(?:\s|$)/.exec(line);
 if(!match||!pv||/\b(?:upperbound|lowerbound)\b/.test(line))return null;
 return {depth:Number(match[1]),type:match[2],raw:Number(match[3]),score:scoreValue(match[2],Number(match[3])),move:pv[1],rank:Number(/\bmultipv (\d+)/.exec(line)?.[1]||1)};
}
export function engineSearch(fen,{elo=null,depth=null,ms=700,multi=1,only=null,signal}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new Error('Canceled'));return;}
  let worker,timer,done=false,min=1320,max=3190,phase='uci';const positions=new Map();
  function finish(error,value){if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(value);}
  const abort=()=>finish(new Error('Canceled'));
  try{worker=new Worker('/assets/games/stockfish-19-lite-single.js');}catch(e){finish(e);return;}
  signal?.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish(new Error('Stockfish took too long to respond.')),25000);
  const send=line=>worker.postMessage(line);
  worker.onerror=()=>finish(new Error('Stockfish could not load. Try refreshing.'));
  worker.onmessage=e=>{
   for(const raw of String(e.data).split('\n')){
    const line=raw.trim(),range=/^option name UCI_Elo type spin default \d+ min (\d+) max (\d+)/.exec(line);
    if(range){min=Number(range[1]);max=Number(range[2]);}
    if(line==='uciok'&&phase==='uci'){
     phase='ready';send('setoption name Hash value 16');send('setoption name MultiPV value '+multi);send('setoption name Skill Level value 20');
     send('setoption name UCI_LimitStrength value '+(elo!==null&&elo>=min&&elo<=max?'true':'false'));
     if(elo!==null&&elo>=min&&elo<=max)send('setoption name UCI_Elo value '+Math.round(elo));
     send('isready');
    }else if(line==='readyok'&&phase==='ready'){
     phase='search';send('position fen '+fen);send('go '+(only?'searchmoves '+only+' ':'')+(depth?'depth '+depth:'movetime '+ms));
    }else if(phase==='search'){
     const info=parseEngineInfo(line);if(info){const old=positions.get(info.rank);if(!old||old.depth<=info.depth)positions.set(info.rank,info);}
     const best=/^bestmove (\S+)/.exec(line);if(best){finish(null,{move:best[1],lines:[...positions.values()].sort((a,b)=>a.rank-b.rank),min,max});return;}
    }
   }
  };
  send('uci');
 });
}
export async function botMove(game,bot,elo,signal){
 const rating=bot.id==='stockfish'?elo:bot.elo,legal=game.moves({verbose:true});
 if(!legal.length)return null;
 let result;
 if(rating<1320){
  result=await engineSearch(game.fen(),{multi:legal.length,depth:3,signal});
  const ranked=result.lines.filter(l=>legal.some(m=>uciMove(m)===l.move)).sort((a,b)=>b.score-a.score);
  if(!ranked.length)throw Error('No engine candidates received.');
  const index=rating<=1?ranked.length-1:Math.min(ranked.length-1,Math.floor((ranked.length-1)*Math.max(.05,1-rating/1320)));
  return legal.find(m=>uciMove(m)===ranked[index].move);
 }
 result=await engineSearch(game.fen(),{elo:rating>=3200?null:rating,ms:bot.id==='amare'?3000:rating>=3200?2000:700,signal});
 const move=legal.find(m=>uciMove(m)===result.move);if(!move)throw Error('Stockfish did not return a legal move.');return move;
}
export async function reviewChessMove(fen,played,signal){
 const best=await engineSearch(fen,{ms:650,signal}),top=best.lines.find(l=>l.rank===1);
 if(!top)throw Error('Analysis unavailable.');
 const same=best.move===played;
 const actual=same?top:(await engineSearch(fen,{ms:650,only:played,signal})).lines.find(l=>l.rank===1);
 if(!actual)throw Error('Analysis unavailable.');
 const loss=Math.max(0,top.score-actual.score);
 return {...classifyMove(loss,same),loss,best:best.move,score:actual};
}
