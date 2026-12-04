import {startQuad,quadMove,quadResign} from '../public/quad-rules.js';
const games={quad:{seats:4,start:options=>startQuad(options.mode,options.elimination),move:quadMove,resign:quadResign}};
const ttl=86400000;
export async function roomsV2Route(req,env,url,user,{reply,fail,body,limited,id}){
 if(url.pathname!=='/api/rooms/v2')return null;
 if(!user)return fail(401,'Sign in required.');
 const db=env.DB,now=Date.now();
 await db.prepare('CREATE TABLE IF NOT EXISTS chroma_rooms_v2(id TEXT PRIMARY KEY,kind TEXT NOT NULL,owner TEXT NOT NULL,seats TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL)').run();
 const get=code=>db.prepare('SELECT * FROM chroma_rooms_v2 WHERE id=? AND updated>?').bind(code,now-ttl).first();
 const unpack=row=>({...row,seats:JSON.parse(row.seats),state:JSON.parse(row.state)});
 const view=row=>({id:row.id,kind:row.kind,seats:row.seats.map(s=>({name:s.name,ready:s.ready})),player:row.seats.findIndex(s=>s.id===user.id),version:row.version,state:row.state});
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
  const code=id(),seats=[{id:user.id,name:user.username,ready:false}],state=games[input.kind].start(input);
  await db.prepare('INSERT INTO chroma_rooms_v2(id,kind,owner,seats,state,updated) VALUES(?,?,?,?,?,?)').bind(code,input.kind,user.id,JSON.stringify(seats),JSON.stringify(state),now).run();
  return reply(201,{room:view(unpack(await get(code)))});
 }
 if(typeof input.id!=='string'||!/^[a-f0-9]{24}$/.test(input.id))return fail(400,'Invalid room code.');
 const raw=await get(input.id);if(!raw)return fail(404,'Room not found or expired.');
 const row=unpack(raw),game=games[row.kind],p=row.seats.findIndex(s=>s.id===user.id);
 const full=row.seats.length===game.seats,started=full&&row.seats.every(s=>s.ready);
 if(input.action==='join'){
  if(p>=0)return result(row);
  if(full)return fail(409,'Room is full.');
  row.seats.push({id:user.id,name:user.username,ready:false});
 }else{
  if(p<0)return fail(404,'Room not found.');
  if(input.version!==row.version)return fail(409,'Room changed; refresh and retry.');
  if(input.action==='ready'){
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
  }else if(input.action==='move'||input.action==='resign'){
   if(!started)return fail(409,'Waiting for all players to ready up.');
   if(input.action==='move'&&row.state.turn!==p)return fail(409,'Not your turn.');
   const next=input.action==='move'?game.move(row.state,input.move):game.resign(row.state,p);
   if(!next)return fail(400,'Illegal action.');
   row.state=next;
  }else return fail(400,'Unknown action.');
 }
 const changed=await db.prepare('UPDATE chroma_rooms_v2 SET seats=?,state=?,version=version+1,updated=? WHERE id=? AND version=?').bind(JSON.stringify(row.seats),JSON.stringify(row.state),now,row.id,row.version).run();
 if(!changed.meta.changes)return fail(409,'Room changed; retry.');
 if(input.action==='leave')return reply(200,{room:null});
 return result(unpack(await get(row.id)));
}
