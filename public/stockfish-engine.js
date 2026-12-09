// Stockfish 19, with reusable UCI workers.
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
// Separate warm workers keep bot play independent of move review. A canceled
// active command retires its worker, preventing stale bestmove replies.
const sessions=new Map();
function newSession(lane){
 let worker=null,init=null,active=null,idleTimer,min=1320,max=3190,tail=Promise.resolve();
 function retire(){
  clearTimeout(idleTimer);worker?.terminate();worker=null;init=null;
 }
 function idle(){clearTimeout(idleTimer);idleTimer=setTimeout(()=>{if(!active)retire();},90000);}
 function initialize(){
  if(init)return init;
  init=new Promise((resolve,reject)=>{
   let w;try{w=new Worker('/assets/games/stockfish-19-lite-single.js');}catch(e){reject(e);return;}
   worker=w;
   const timer=setTimeout(()=>{if(worker===w)retire();reject(Error('Stockfish startup timed out.'));},15000);
   w.onerror=()=>{clearTimeout(timer);if(worker===w)retire();reject(Error('Stockfish could not load. Try refreshing.'));};
   w.onmessage=e=>{for(const raw of String(e.data).split('\n')){
    const line=raw.trim(),range=/^option name UCI_Elo type spin default \d+ min (\d+) max (\d+)/.exec(line);
    if(range){min=Number(range[1]);max=Number(range[2]);}
    if(line==='uciok'){clearTimeout(timer);idle();resolve(w);return;}
   }};
   w.postMessage('uci');
  });
  init.catch(()=>{if(!worker)init=null;});return init;
 }
 async function run(fen,{elo=null,depth=null,ms=350,multi=1,only=null,signal}={}){
  if(signal?.aborted)throw Error('Canceled');
  clearTimeout(idleTimer);
  const w=await initialize();
  if(signal?.aborted){idle();throw Error('Canceled');}
  clearTimeout(idleTimer);
  return new Promise((resolve,reject)=>{
   let done=false,phase='ready';const positions=new Map();
   const timer=setTimeout(()=>finish(Error('Stockfish search timed out.'),null,true),Math.max(6000,ms+4000));
   function finish(error,value,reset=false){
    if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);active=null;
    if(reset)retire();else idle();
    error?reject(error):resolve(value);
   }
   const abort=()=>finish(Error('Canceled'),null,true);
   active=abort;signal?.addEventListener('abort',abort,{once:true});
   const send=line=>w.postMessage(line);
   w.onerror=()=>finish(Error('Stockfish stopped unexpectedly.'),null,true);
   w.onmessage=e=>{for(const raw of String(e.data).split('\n')){
    const line=raw.trim();
    if(line==='readyok'&&phase==='ready'){
     phase='search';send('position fen '+fen);send('go '+(depth?'depth '+depth:'movetime '+ms)+(only?' searchmoves '+only:''));
    }else if(phase==='search'){
     const info=parseEngineInfo(line);if(info){const old=positions.get(info.rank);if(!old||old.depth<=info.depth)positions.set(info.rank,info);}
     const best=/^bestmove (\S+)/.exec(line);if(best){finish(null,{move:best[1],lines:[...positions.values()].sort((a,b)=>a.rank-b.rank),min,max});return;}
    }
   }};
   send('setoption name Hash value 16');send('setoption name MultiPV value '+multi);send('setoption name Skill Level value 20');
   const limited=elo!==null&&elo>=min&&elo<=max;
   send('setoption name UCI_LimitStrength value '+limited);if(limited)send('setoption name UCI_Elo value '+Math.round(elo));send('isready');
  });
 }
 return {warm:()=>initialize().catch(()=>{}),search(fen,options){const job=tail.then(()=>run(fen,options));tail=job.catch(()=>{});return job;}};
}
function session(lane){if(!sessions.has(lane))sessions.set(lane,newSession(lane));return sessions.get(lane);}
export function warmStockfish(){return session('bot').warm();}
export function engineSearch(fen,options={}){return session(options.lane||'review').search(fen,options);}
export async function botMove(game,bot,elo,signal){
 const rating=bot.id==='stockfish'?elo:bot.elo,legal=game.moves({verbose:true});
 if(!legal.length)return null;
 let result;
 if(rating<1320){
  result=await engineSearch(game.fen(),{multi:legal.length,ms:180,signal,lane:'bot'});
  const ranked=result.lines.filter(l=>legal.some(m=>uciMove(m)===l.move)).sort((a,b)=>b.score-a.score);
  if(ranked.length<2&&legal.length>1){const best=result.move;return legal.find(m=>uciMove(m)!==best)||legal[0];}if(!ranked.length)return legal[0];
  const index=rating<=1?ranked.length-1:Math.min(ranked.length-1,Math.floor((ranked.length-1)*Math.max(.05,1-rating/1320)));
  return legal.find(m=>uciMove(m)===ranked[index].move);
 }
 result=await engineSearch(game.fen(),{elo:rating>=3200?null:rating,ms:bot.id==='amare'?650:rating>=3200?500:220,signal,lane:'bot'});
 const move=legal.find(m=>uciMove(m)===result.move);if(!move)throw Error('Stockfish did not return a legal move.');return move;
}
export async function ownerBestMove(game,signal){const result=await engineSearch(game.fen(),{ms:450,signal,lane:'owner'});const legal=game.moves({verbose:true});const move=legal.find(m=>uciMove(m)===result.move);if(!move)throw Error('No legal engine move found.');return move;}
export async function reviewChessMove(fen,played,signal){
 const best=await engineSearch(fen,{ms:220,signal}),top=best.lines.find(l=>l.rank===1);
 if(!top)throw Error('Analysis unavailable.');
 const same=best.move===played;
 const actual=same?top:(await engineSearch(fen,{ms:180,only:played,signal})).lines.find(l=>l.rank===1);
 if(!actual)throw Error('Analysis unavailable.');
 const loss=Math.max(0,top.score-actual.score);
 return {...classifyMove(loss,same),loss,best:best.move,score:actual};
}
