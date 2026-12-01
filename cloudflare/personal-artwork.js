import {randomBytes} from 'node:crypto';
export const MAX_PERSONAL_PNG=1024*1024;
const schema="CREATE TABLE IF NOT EXISTS chroma_personal_artwork (user_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,version TEXT NOT NULL,name TEXT NOT NULL,data TEXT NOT NULL)";
async function ensure(db){await db.prepare(schema).run();}
const view=row=>row?{name:row.name,url:'/api/privacy/personal/image/'+row.version}:null;
export async function personalArtwork(db,userId){
 await ensure(db);
 return view(await db.prepare('SELECT version,name FROM chroma_personal_artwork WHERE user_id=?').bind(userId).first());
}
// The bounded PNG-only format fits below D1's row limit, including base64 encoding.
export function decodePersonalPng(data){
 const invalid=()=>{throw Error('Choose a valid PNG up to 1 MiB and 4096 × 4096 pixels.');};
 if(typeof data!=='string'||data.length>Math.ceil(MAX_PERSONAL_PNG/3)*4+32)invalid();
 const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
 if(!match)invalid();
 const bytes=Buffer.from(match[1],'base64');
 if(bytes.length<45||bytes.length>MAX_PERSONAL_PNG||bytes.toString('base64')!==match[1]||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))invalid();
 if(bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR')invalid();
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
 if(!width||!height||width>4096||height>4096)invalid();
 let cursor=8,hasData=false,ended=false;
 while(cursor+12<=bytes.length){
  const length=bytes.readUInt32BE(cursor),type=bytes.toString('ascii',cursor+4,cursor+8);
  if(length>bytes.length-cursor-12)invalid();
  if(type==='IDAT'&&length)hasData=true;
  cursor+=length+12;
  if(type==='IEND'){ended=length===0&&cursor===bytes.length;break;}
 }
 if(!hasData||!ended)invalid();
 return bytes;
}
export async function personalArtworkRoute(req,env,url,user,{reply,fail,body,limited}){
 const base='/api/privacy/personal',image=/^\/api\/privacy\/personal\/image\/([a-f0-9]{24})$/.exec(url.pathname);
 if(url.pathname!==base&&!image)return null;
 if(!user)return fail(401,'Sign in required');
 const db=env.DB;
 if(image){
  if(req.method!=='GET')return fail(405,'Method not allowed');
  await ensure(db);
  const row=await db.prepare('SELECT data FROM chroma_personal_artwork WHERE user_id=? AND version=?').bind(user.id,image[1]).first();
  if(!row)return fail(404,'Image not found');
  return new Response(decodePersonalPng(row.data),{headers:{'Content-Type':'image/png','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }
 if(req.method==='GET')return reply(200,{personal:await personalArtwork(db,user.id)});
 if(req.method!=='POST')return fail(405,'Method not allowed');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 if(await limited(db,req,'personal-artwork:'+user.id,20))return fail(429,'Try again later');
 let input;try{input=await body(req,1400000);}catch(e){return fail(400,e.message);}
 if(input.action==='upload'){
  try{decodePersonalPng(input.data);}catch(e){return fail(400,e.message);}
  const version=randomBytes(12).toString('hex'),name=typeof input.name==='string'?input.name.trim().slice(0,80):'';
  await ensure(db);
  await db.prepare('INSERT INTO chroma_personal_artwork(user_id,version,name,data) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET version=excluded.version,name=excluded.name,data=excluded.data').bind(user.id,version,name||'Personal cover.png',input.data).run();
 }else if(input.action==='default'){
  await ensure(db);
  await db.prepare('DELETE FROM chroma_personal_artwork WHERE user_id=?').bind(user.id).run();
 }else return fail(400,'Unknown artwork action');
 return reply(200,{personal:await personalArtwork(db,user.id)});
}
