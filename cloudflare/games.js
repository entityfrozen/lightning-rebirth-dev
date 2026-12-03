import {Chess} from 'chess.js';
import {connectMove,connectWinner} from '../public/game-rules.js';
const kinds=new Set(['chess','connect4']),ttl=86400000;
export function initialGame(kind){return kind==='chess'?{moves:[],turn:1,result:0}:{board:Array(42).fill(0),turn:1,result:0};}
export function applyGameMove(kind,state,move){
 if(state.result)return null;
 if(kind==='connect4'){const board=connectMove(state.board,move?.column,state.turn);return board?{board,turn:3-state.turn,result:connectWinner(board)}:null;}
 if(kind!=='chess'||typeof move?.from!=='string'||typeof move?.to!=='string'||!['q','r','b','n'].includes(move?.promotion||'q'))return null;
 try{const chess=new Chess();for(const previous of state.moves)chess.move(previous);const played=chess.move({from:move.from,to:move.to,promotion:move.promotion||'q'}),moves=[...state.moves,played.san];return {moves,turn:chess.turn()==='w'?1:2,result:chess.isCheckmate()?state.turn:chess.isDraw()||moves.length>=600?3:0};}catch{return null;}
}
function view(row,user){return {id:row.id,kind:row.kind,host:row.host_name,guest:row.guest_name||null,player:row.host_id===user.id?1:2,version:row.version,state:JSON.parse(row.state)};}
export async function gamesRoute(req,env,url,user,{reply,fail,body,limited,id}){
 if(url.pathname!=='/api/games/room')return null;
 if(!user)return fail(401,'Sign in required.');
 const db=env.DB,now=Date.now();
 await db.prepare('CREATE TABLE IF NOT EXISTS chroma_game_rooms(id TEXT PRIMARY KEY,kind TEXT NOT NULL,host_id TEXT NOT NULL,host_name TEXT NOT NULL,guest_id TEXT,guest_name TEXT,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL)').run();
 const get=code=>db.prepare('SELECT * FROM chroma_game_rooms WHERE id=? AND updated>?').bind(code,now-ttl).first();
 if(req.method==='GET'){const room=await get(url.searchParams.get('id')||'');return room&&[room.host_id,room.guest_id].includes(user.id)?reply(200,{room:view(room,user)}):fail(404,'Room not found.');}
 if(req.method!=='POST')return fail(405,'Method not allowed.');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin.');
 if(await limited(db,req,'games:'+user.id,120))return fail(429,'Too many game actions.');
 let input;try{input=await body(req,4000);}catch(e){return fail(400,e.message);}
 if(!input||typeof input!=='object')return fail(400,'Invalid action.');
 if(input.action==='create'){
  if(!kinds.has(input.kind))return fail(400,'Unknown multiplayer game.');
  await db.prepare('DELETE FROM chroma_game_rooms WHERE updated<=?').bind(now-ttl).run();
  const count=await db.prepare('SELECT count(*) AS n FROM chroma_game_rooms WHERE host_id=? AND updated>?').bind(user.id,now-ttl).first();
  if(count.n>=20)return fail(429,'Room limit reached. Rooms expire after 24 hours of inactivity.');
  const code=id();await db.prepare('INSERT INTO chroma_game_rooms(id,kind,host_id,host_name,state,updated) VALUES(?,?,?,?,?,?)').bind(code,input.kind,user.id,user.username,JSON.stringify(initialGame(input.kind)),now).run();return reply(201,{room:view(await get(code),user)});
 }
 if(typeof input.id!=='string'||!/^[a-f0-9]{24}$/.test(input.id))return fail(400,'Invalid room code.');
 const room=await get(input.id);if(!room)return fail(404,'Room not found or expired.');
 if(input.kind&&input.kind!==room.kind)return fail(400,'This room is for a different game.');
 if(input.action==='join'){if(room.host_id!==user.id&&room.guest_id!==user.id){const joined=await db.prepare('UPDATE chroma_game_rooms SET guest_id=?,guest_name=?,version=version+1,updated=? WHERE id=? AND guest_id IS NULL').bind(user.id,user.username,now,room.id).run();if(!joined.meta.changes)return fail(409,'This room is full.');}return reply(200,{room:view(await get(room.id),user)});}
 if(![room.host_id,room.guest_id].includes(user.id))return fail(404,'Room not found.');
 if(input.action==='move'){
  if(!room.guest_id)return fail(409,'Waiting for an opponent.');
  const player=room.host_id===user.id?1:2,state=JSON.parse(room.state);if(state.turn!==player||input.version!==room.version)return fail(409,'The game changed. Try again.');
  const next=applyGameMove(room.kind,state,input.move);if(!next)return fail(400,'Illegal move.');
  const changed=await db.prepare('UPDATE chroma_game_rooms SET state=?,version=version+1,updated=? WHERE id=? AND version=?').bind(JSON.stringify(next),now,room.id,room.version).run();if(!changed.meta.changes)return fail(409,'The game changed.');
  return reply(200,{room:view(await get(room.id),user)});
 }
 return fail(400,'Unknown game action.');
}
