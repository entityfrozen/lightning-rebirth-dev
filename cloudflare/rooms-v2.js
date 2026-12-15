import {fromChess as variantFromChess,ownerEdit as variantOwnerEdit,applyMove as variantMove,special as variantSpecial} from '../public/armory-rules.js';
import {Chess} from 'chess.js';
import {initialGame,applyGameMove} from './games.js';
import {startQuad,quadMove,quadResign} from '../public/quad-rules.js';
const twoPlayer=kind=>({seats:2,start:()=>({...initialGame(kind),turn:0,winner:null}),move:(state,move)=>{if(state.winner!==null)return null;const next=applyGameMove(kind,{...state,turn:state.turn+1},move);return next?{...next,turn:next.turn-1,winner:next.result===3?[]:next.result?[next.result-1]:null}:null;},resign:(state,p)=>state.winner===null?{...state,result:2-p,winner:[1-p]}:null});
const games={quad:{seats:4,start:options=>startQuad(options.mode,options.elimination),move:quadMove,resign:quadResign},chess:twoPlayer('chess'),connect4:twoPlayer('connect4')};
const ttl=86400000;
// Classic chess owner powers are authorized on the server.
// Store the edited position alongside the original SAN history. Returning
// to standard chess restores that exact history, not a malformed FEN.
function variantRoomState(base,variant,event){
 const winner=variant.winner==='w'?0:variant.winner==='b'?1:null;
 return {...base,variant,turn:variant.turn==='w'?0:1,result:variant.winner==='draw'?3:winner===null?0:winner+1,winner:variant.winner==='draw'?[]:winner===null?null:[winner],chaos:{effect:null,event,serial:(base.chaos?.serial||0)+1}};
}
export function chessVariantAction(row,user,input,started){
 if(row.kind!=='chess'||!started)return {status:409,error:'Start a classic chess match first.'};
 const p=row.seats.findIndex(s=>s.id===user.id);
 if(p<0)return {status:403,error:'Join the match first.'};
 const side=p===0?'w':'b',admin=user.role==='admin',variant=row.state.variant;
 if(input.action==='variant-owner'){
  if(!admin)return {status:403,error:'Owner panel requires admin access.'};
  if(input.op==='restore'){
   if(!variant)return {status:400,error:'No edited position.'};
   const {variant:discard,variantBase,...rest}=row.state;
   return {state:{...rest,...variantBase,chaos:{effect:null,event:'Admin restored standard chess.',serial:(rest.chaos?.serial||0)+1}}};
  }
  if(input.op==='open'){
   if(variant)return {state:row.state};
   if(row.state.winner!==null)return {status:409,error:'Match already ended.'};
   const board=new Chess();for(const san of row.state.moves)board.move(san);
   return {state:variantRoomState({...row.state,variantBase:{turn:row.state.turn,result:row.state.result,winner:row.state.winner}},variantFromChess(board),'Admin enabled board editing.')};
  }
  if(!variant)return {status:409,error:'Open board editor first.'};
  const out=variantOwnerEdit(variant,input,side);
  return out?{state:variantRoomState(row.state,out.state,'Admin: '+out.text)}:{status:400,error:'Cannot apply that edit.'};
 }
 if(!variant||variant.winner||variant.turn!==side)return {status:409,error:'Not your turn.'};
 const out=input.action==='variant-move'?variantMove(variant,input.piece,input.to):variantSpecial(variant,input.piece);
 return out?{state:variantRoomState(row.state,out.state,out.text)}:{status:400,error:'Invalid move.'};
}
export function chessChaosAction(row,user,input,started,game){
 if(user.role!=='admin'||row.kind!=='chess'||!row.seats.some(s=>s.id===user.id))return {status:403,error:'Owner controls require a seated admin in a chess room.'};
 if(!started||row.state.winner!==null)return {status:409,error:'Start an active match first.'};
 if(row.state.variant)return {status:409,error:'Use the board editor.'};
 const chaos=row.state.chaos||{effect:null,serial:0};
 const event=(text,effect=chaos.effect)=>({...chaos,effect,event:text,serial:(chaos.serial||0)+1});
 if(input.power==='clear')return {state:{...row.state,chaos:event(user.username+' restored the board.',null)}};
 if(input.power==='force'){
  if(row.seats[row.state.turn]?.id===user.id)return {status:400,error:'Force move is for the other player’s turn.'};
  const next=game.move(row.state,input.move);
  if(!next)return {status:400,error:'Choose a legal move.'};
  return {state:{...next,chaos:event(user.username+' forced '+next.moves.at(-1)+'.',null)}};
 }
 if(!['size','spin','glow'].includes(input.power)||typeof input.square!=='string'||!/^[a-h][1-8]$/.test(input.square))return {status:400,error:'Invalid piece effect.'};
 // Replay through the same game model to verify the square is occupied.
 const board=new Chess();for(const m of row.state.moves)board.move(m);
 if(!board.get(input.square))return {status:400,error:'Choose an occupied square.'};
 const scale=input.power==='size'?Number(input.scale):1;
 if(!Number.isFinite(scale)||scale<0.5||scale>8)return {status:400,error:'Size must be between 0.5 and 8.'};
 return {state:{...row.state,chaos:event(user.username+' used '+input.power+' on '+input.square+'.',{square:input.square,power:input.power,scale})}};
}
// Keep matching in the same database as rooms. A conditional insert and
// assignment run in one D1 batch, so two pollers cannot seat the same player.
const queueModes={classic:{kind:'chess',size:2,options:{}},quad:{kind:'quad',size:4,options:{mode:'ffa',elimination:'freeze'}},teams:{kind:'quad',size:4,options:{mode:'teams',elimination:'freeze'}}};
const queueSchema=[
 'CREATE TABLE IF NOT EXISTS chess_queue(user_id TEXT PRIMARY KEY,mode TEXT NOT NULL,joined INTEGER NOT NULL,seen INTEGER NOT NULL,room_id TEXT)',
 'CREATE INDEX IF NOT EXISTS chess_queue_wait ON chess_queue(mode,room_id,seen,joined)',
 'CREATE TABLE IF NOT EXISTS c12_blocks (owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,target TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,PRIMARY KEY(owner,target))'
];
const queueEligible="coalesce(json_extract(a.record,'$.enabled'),1)=1 AND coalesce(json_extract(a.record,'$.approved'),1)=1 AND coalesce(json_extract(a.record,'$.reviewStatus'),'')!='rejected' AND (json_extract(a.record,'$.expiresAt') IS NULL OR json_extract(a.record,'$.expiresAt')>?)";
async function chessQueue(db,user,input,now,{reply,fail,id,get,unpack,view}){
 await db.batch(queueSchema.map(q=>db.prepare(q)));
 const sql=(q,...args)=>db.prepare(q).bind(...args);
 const own=()=>sql('SELECT * FROM chess_queue WHERE user_id=?',user.id).first();
 const cutoff=now-35000;
 await sql('DELETE FROM chess_queue WHERE (room_id IS NULL AND seen<?) OR (room_id IS NOT NULL AND seen<?)',cutoff,now-600000).run();
 let entry=await own();
 const matched=async row=>{
  if(!row?.room_id)return null;
  const raw=await get(row.room_id);if(raw){const room=unpack(raw);if(room.seats.some(s=>s.id===user.id))return reply(200,{status:'matched',room:view(room)});}
  await sql('DELETE FROM chess_queue WHERE user_id=? AND room_id=?',user.id,row.room_id).run();return null;
 };
 if(input.action==='queue-ack'){
  if(typeof input.id!=='string'||!/^[a-f0-9]{24}$/.test(input.id))return fail(400,'Invalid room.');
  await sql('DELETE FROM chess_queue WHERE user_id=? AND room_id=?',user.id,input.id).run();return reply(200,{status:'idle'});
 }
 if(input.action==='queue-cancel'){
  await sql('DELETE FROM chess_queue WHERE user_id=? AND room_id IS NULL',user.id).run();
  return await matched(await own())||reply(200,{status:'idle'});
 }
 const existing=await matched(entry);if(existing)return existing;
 if(entry?.room_id)entry=null;
 if(input.action==='queue-start'){
  if(!Object.hasOwn(queueModes,input.mode))return fail(400,'Unknown queue.');
  await sql('INSERT INTO chess_queue(user_id,mode,joined,seen) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET mode=excluded.mode,joined=CASE WHEN chess_queue.mode=excluded.mode THEN chess_queue.joined ELSE excluded.joined END,seen=excluded.seen WHERE chess_queue.room_id IS NULL',user.id,input.mode,now,now).run();
 }else if(input.action==='queue-poll'){
  if(!entry)return reply(200,{status:'idle'});
  await sql('UPDATE chess_queue SET seen=? WHERE user_id=? AND room_id IS NULL',now,user.id).run();
 }else return fail(400,'Unknown queue action.');
 entry=await own();const already=await matched(entry);if(already)return already;
 if(!entry||!Object.hasOwn(queueModes,entry.mode))return reply(200,{status:'idle'});
 const mode=queueModes[entry.mode];
 const pool=(await sql("SELECT q.user_id,a.username FROM chess_queue q JOIN accounts a ON a.id=q.user_id WHERE q.mode=? AND q.room_id IS NULL AND q.seen>=? AND "+queueEligible+" ORDER BY q.joined,q.user_id LIMIT 48",entry.mode,cutoff,now).all()).results;
 const me=pool.find(p=>p.user_id===user.id);
 if(me&&pool.length>=mode.size){
  const ids=pool.map(p=>p.user_id),marks=ids.map(()=>'?').join(',');
  const blocks=(await sql('SELECT owner,target FROM c12_blocks WHERE owner IN ('+marks+') AND target IN ('+marks+')',...ids,...ids).all()).results;
  const chosen=[me];
  for(const p of pool){if(p.user_id===me.user_id)continue;if(chosen.some(q=>blocks.some(b=>(b.owner===q.user_id&&b.target===p.user_id)||(b.target===q.user_id&&b.owner===p.user_id))))continue;chosen.push(p);if(chosen.length===mode.size)break;}
  if(chosen.length===mode.size){
   // Randomize colors rather than giving the polling client white every time.
   for(let i=chosen.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[chosen[i],chosen[j]]=[chosen[j],chosen[i]];}
   const code=id(),users=chosen.map(p=>p.user_id),ph=users.map(()=>'?').join(','),seats=chosen.map(p=>({id:p.user_id,name:p.username,ready:false})),state=games[mode.kind].start(mode.options);
   const insert=sql("INSERT INTO chroma_rooms_v2(id,kind,owner,seats,state,updated) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM chess_queue q JOIN accounts a ON a.id=q.user_id WHERE q.user_id IN ("+ph+") AND q.mode=? AND q.room_id IS NULL AND q.seen>=? AND "+queueEligible+")=? AND NOT EXISTS(SELECT 1 FROM c12_blocks WHERE owner IN ("+ph+") AND target IN ("+ph+"))",code,mode.kind,seats[0].id,JSON.stringify(seats),JSON.stringify(state),now,...users,entry.mode,cutoff,now,mode.size,...users,...users);
   const assign=sql('UPDATE chess_queue SET room_id=?,seen=? WHERE user_id IN ('+ph+') AND room_id IS NULL AND EXISTS(SELECT 1 FROM chroma_rooms_v2 WHERE id=?)',code,now,...users,code);
   await db.batch([insert,assign]);
   const found=await matched(await own());if(found)return found;
  }
 }
 const count=await sql('SELECT count(*) AS n FROM chess_queue WHERE mode=? AND room_id IS NULL AND seen>=?',entry.mode,cutoff).first();
 return reply(200,{status:'waiting',mode:entry.mode,waiting:count.n,needed:mode.size,joined:entry.joined});
}
export async function roomsV2Route(req,env,url,user,{reply,fail,body,limited,id}){
 if(url.pathname!=='/api/rooms/v2')return null;
 if(!user)return fail(401,'Sign in required.');
 const db=env.DB,now=Date.now();
 await db.prepare('CREATE TABLE IF NOT EXISTS chroma_rooms_v2(id TEXT PRIMARY KEY,kind TEXT NOT NULL,owner TEXT NOT NULL,seats TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL)').run();
 const get=code=>db.prepare('SELECT * FROM chroma_rooms_v2 WHERE id=? AND updated>?').bind(code,now-ttl).first();
 const unpack=row=>({...row,seats:JSON.parse(row.seats),state:JSON.parse(row.state)});
 const view=row=>({id:row.id,kind:row.kind,seats:row.seats.map(s=>({name:s.name,ready:s.ready,rematch:!!s.rematch})),player:row.seats.findIndex(s=>s.id===user.id),version:row.version,state:row.state,started:row.seats.length===games[row.kind].seats&&row.seats.every(s=>s.ready)});
 const result=row=>reply(200,{room:view(row)});
 const member=row=>row.seats.some(s=>s.id===user.id);
 if(req.method==='GET'){
  const code=url.searchParams.get('id')||'';
  if(!/^[a-f0-9]{24}$/.test(code))return fail(400,'Invalid room code.');
  const raw=await get(code);if(!raw)return fail(404,'Room not found.');
  const row=unpack(raw);return member(row)?result(row):fail(404,'Room not found.');
 }
 if(req.method!=='POST')return fail(405,'Method not allowed.');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin.');
 if(await limited(db,req,'rooms-v2:'+user.id,120))return fail(429,'Too many room actions.');
 let input;try{input=await body(req,4000);}catch(e){return fail(400,e.message);}
 if(!input||typeof input!=='object')return fail(400,'Invalid action.');
 if(['queue-start','queue-poll','queue-cancel','queue-ack'].includes(input.action))return chessQueue(db,user,input,now,{reply,fail,id,get,unpack,view});
 if(input.action==='create'){
  if(!Object.hasOwn(games,input.kind))return fail(400,'Unknown game.');
  await db.prepare('DELETE FROM chroma_rooms_v2 WHERE updated<=?').bind(now-ttl).run();
  const count=await db.prepare('SELECT count(*) AS n FROM chroma_rooms_v2 WHERE owner=? AND updated>?').bind(user.id,now-ttl).first();
  if(count.n>=20)return fail(429,'Room limit reached.');
  const code=id(),seats=[{id:user.id,name:user.username,ready:false}],state=games[input.kind].start(input);
  await db.prepare('INSERT INTO chroma_rooms_v2(id,kind,owner,seats,state,updated) VALUES(?,?,?,?,?,?)').bind(code,input.kind,user.id,JSON.stringify(seats),JSON.stringify(state),now).run();
  return reply(201,{room:view(unpack(await get(code)))});
 }
 if(typeof input.id!=='string'||!/^[a-f0-9]{24}$/.test(input.id))return fail(400,'Invalid room code.');
 const raw=await get(input.id);if(!raw)return fail(404,'Room not found or expired.');
 const row=unpack(raw),game=games[row.kind],p=row.seats.findIndex(s=>s.id===user.id);
 if(input.kind&&input.kind!==row.kind)return fail(400,'Room is for a different game.');
 const full=row.seats.length===game.seats,started=full&&row.seats.every(s=>s.ready);
 if(input.action==='join'){
  if(p>=0)return result(row);
  if(full)return fail(409,'Room is full.');
  row.seats.push({id:user.id,name:user.username,ready:false});
 }else{
  if(p<0)return fail(404,'Room not found.');
  if(input.version!==row.version)return fail(409,'Room changed; refresh and retry.');
  if(input.action==='rematch'){
   if(!started||row.state.winner===null)return fail(409,'Finish the current match first.');
   row.seats[p].rematch=!row.seats[p].rematch;
   if(row.seats.every(s=>s.rematch)){const chaos=row.state.chaos;row.state=game.start(row.state);if(chaos)row.state.chaos={effect:null,event:'',serial:chaos.serial+1};row.seats.forEach(s=>{delete s.rematch;});}
  }else if(input.action==='ready'){
   if(started)return fail(409,'Match already started.');
   row.seats[p].ready=!row.seats[p].ready;
  }else if(input.action==='leave'){
   if(started)return fail(409,'Resign from a running match.');
   row.seats.splice(p,1);
   if(!row.seats.length){
    const deleted=await db.prepare('DELETE FROM chroma_rooms_v2 WHERE id=? AND version=?').bind(row.id,row.version).run();
    return deleted.meta.changes?reply(200,{room:null}):fail(409,'Room changed; retry.');
   }
   row.seats.forEach(s=>{s.ready=false;});
  }else if(['variant-owner','variant-move','variant-special'].includes(input.action)){
   const outcome=chessVariantAction(row,user,input,started);if(outcome.error)return fail(outcome.status,outcome.error);row.state=outcome.state;
  }else if(input.action==='owner-power'){
   const outcome=chessChaosAction(row,user,input,started,game);if(outcome.error)return fail(outcome.status,outcome.error);row.state=outcome.state;
  }else if(input.action==='move'||input.action==='resign'){
   if(!started)return fail(409,'Waiting for all players to ready up.');
   if(input.action==='move'&&row.state.variant)return fail(409,'Use the edited board.');
   if(input.action==='move'&&row.state.turn!==p)return fail(409,'Not your turn.');
   if(input.action==='resign'&&row.state.variant){if(row.state.variant.winner)return fail(409,'Match already ended.');row.state.variant={...row.state.variant,winner:p===0?'b':'w'};}
   const next=input.action==='move'?game.move(row.state,input.move):game.resign(row.state,p);
   if(!next)return fail(400,'Illegal action.');
   if(row.state.chaos)next.chaos={...row.state.chaos,effect:null};row.state=next;
  }else return fail(400,'Unknown action.');
 }
 const changed=await db.prepare('UPDATE chroma_rooms_v2 SET seats=?,state=?,version=version+1,updated=? WHERE id=? AND version=?').bind(JSON.stringify(row.seats),JSON.stringify(row.state),now,row.id,row.version).run();
 if(!changed.meta.changes)return fail(409,'Room changed; retry.');
 if(input.action==='leave')return reply(200,{room:null});
 return result(unpack(await get(row.id)));
}
