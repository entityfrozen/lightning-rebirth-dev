import {Chess} from 'chess.js';
import {initialGame,applyGameMove} from './games.js';
import {startQuad,quadMove,quadResign} from '../public/quad-rules.js';
const twoPlayer=kind=>({seats:2,start:()=>({...initialGame(kind),turn:0,winner:null}),move:(state,move)=>{if(state.winner!==null)return null;const next=applyGameMove(kind,{...state,turn:state.turn+1},move);return next?{...next,turn:next.turn-1,winner:next.result===3?[]:next.result?[next.result-1]:null}:null;},resign:(state,p)=>state.winner===null?{...state,result:2-p,winner:[1-p]}:null});
const games={quad:{seats:4,start:options=>startQuad(options.mode,options.elimination),move:quadMove,resign:quadResign},chess:twoPlayer('chess'),connect4:twoPlayer('connect4')};
const ttl=86400000;
// Chaos rooms are explicitly labeled, and the server alone authorizes owner effects.
export function chessChaosAction(row,user,input,started,game){
 if(user.role!=='admin'||row.kind!=='chess'||!row.state.chaos)return {status:403,error:'Owner controls require an admin in a Chaos Chess room.'};
 if(!started||row.state.winner!==null)return {status:409,error:'Start an active match first.'};
 const chaos=row.state.chaos;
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
 if(input.action==='create'){
  if(!Object.hasOwn(games,input.kind))return fail(400,'Unknown game.');
  await db.prepare('DELETE FROM chroma_rooms_v2 WHERE updated<=?').bind(now-ttl).run();
  const count=await db.prepare('SELECT count(*) AS n FROM chroma_rooms_v2 WHERE owner=? AND updated>?').bind(user.id,now-ttl).first();
  if(count.n>=20)return fail(429,'Room limit reached.');
  if(input.chaos===true&&(input.kind!=='chess'||user.role!=='admin'))return fail(403,'Only admins can create Chaos Chess rooms.');
  const code=id(),seats=[{id:user.id,name:user.username,ready:false}],state=games[input.kind].start(input);
  if(input.chaos===true)state.chaos={effect:null,event:'Chaos Chess — admin powers enabled.',serial:0};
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
   if(row.seats.every(s=>s.rematch)){const chaos=row.state.chaos;row.state=game.start(row.state);if(chaos)row.state.chaos={effect:null,event:'New Chaos Chess round.',serial:chaos.serial+1};row.seats.forEach(s=>{delete s.rematch;});}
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
  }else if(input.action==='owner-power'){
   const outcome=chessChaosAction(row,user,input,started,game);if(outcome.error)return fail(outcome.status,outcome.error);row.state=outcome.state;
  }else if(input.action==='move'||input.action==='resign'){
   if(!started)return fail(409,'Waiting for all players to ready up.');
   if(input.action==='move'&&row.state.turn!==p)return fail(409,'Not your turn.');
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
