import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';

const providers={nvidia:'NVIDIA_API_KEY',tavily:'TAVILY_API_KEY'};
const staff=new Set(['admin','moderator','community_manager']);
const keySchema='CREATE TABLE IF NOT EXISTS chroma_provider_keys (provider TEXT PRIMARY KEY, sealed TEXT NOT NULL, updated_at TEXT NOT NULL)';
const logSchema='CREATE TABLE IF NOT EXISTS chroma_admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL)';
export const isMuted=(user,now=Date.now())=>Number(user?.mutedUntil||0)>now;
export const canManage=(actor,target)=>actor.id!==target.id&&target.role!=='admin'&&(actor.role==='admin'||(staff.has(actor.role)&&(!target.role||target.role==='user')));
export const secureStorage=env=>typeof env.CHROMA_CONFIG_KEY==='string'&&/^[a-f0-9]{64}$/i.test(env.CHROMA_CONFIG_KEY);
function encryptionKey(env){if(!secureStorage(env))throw Error('Secure key storage unavailable');return Buffer.from(env.CHROMA_CONFIG_KEY,'hex');}
export function sealKey(value,provider,env){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(env),iv);
 cipher.setAAD(Buffer.from(provider));
 const bytes=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
 return [iv,cipher.getAuthTag(),bytes].map(x=>x.toString('base64url')).join('.');
}
export function openKey(value,provider,env){
 const [iv,tag,bytes]=value.split('.').map(x=>Buffer.from(x,'base64url'));
 const cipher=createDecipheriv('aes-256-gcm',encryptionKey(env),iv);
 cipher.setAAD(Buffer.from(provider));cipher.setAuthTag(tag);
 return Buffer.concat([cipher.update(bytes),cipher.final()]).toString('utf8');
}
export async function providerKeys(env){
 await env.DB.prepare(keySchema).run();
 const {results}=await env.DB.prepare('SELECT provider,sealed FROM chroma_provider_keys').all();
 const keys={NVIDIA_API_KEY:env.NVIDIA_API_KEY,TAVILY_API_KEY:env.TAVILY_API_KEY};
 for(const row of results)if(Object.hasOwn(providers,row.provider))keys[providers[row.provider]]=openKey(row.sealed,row.provider,env);
 return keys;
}
export async function audit(db,actor,action,target){
 await db.prepare(logSchema).run();
 await db.prepare('INSERT INTO chroma_admin_audit(actor,action,target,created_at) VALUES(?,?,?,?)').bind(actor,action,target,new Date().toISOString()).run();
}
export async function adminRoute(req,env,url,u,{reply,fail,body,limited}){
 const p=url.pathname,m=req.method,db=env.DB;
 if(!['/api/admin/providers','/api/admin/audit','/api/admin/moderation','/api/admin/accounts/delete','/api/admin/accounts/revoke','/api/admin/accounts/mute'].includes(p))return null;
 if(!u)return fail(401,'Sign in required');
 const moderation=p.endsWith('/moderation')||p.endsWith('/mute');
 if(moderation?!staff.has(u.role):u.role!=='admin')return fail(403,'Not authorized');
 if(m==='POST'&&req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 if(m==='GET'){
  if(p.endsWith('/providers')){
   await db.prepare(keySchema).run();
   const {results}=await db.prepare('SELECT provider,updated_at FROM chroma_provider_keys').all();
   return reply(200,{secureStorage:secureStorage(env),providers:Object.keys(providers).map(name=>{const row=results.find(x=>x.provider===name);return {name,configured:!!row||!!env[providers[name]],source:row?'admin':env[providers[name]]?'environment':'none',updatedAt:row?.updated_at||null};})});
  }
  if(p.endsWith('/audit')){
   await db.prepare(logSchema).run();
   const {results}=await db.prepare('SELECT actor,action,target,created_at AS createdAt FROM chroma_admin_audit ORDER BY id DESC LIMIT 100').all();
   return reply(200,{entries:results});
  }
  if(p.endsWith('/moderation')){
   const [members,messages]=await db.batch([
    db.prepare("SELECT id,username,coalesce(json_extract(record,'$.role'),'user') AS role,coalesce(json_extract(record,'$.mutedUntil'),0) AS mutedUntil FROM accounts ORDER BY username"),
    db.prepare("SELECT c.id,c.user_id AS userId,c.channel,c.text,c.created_at AS createdAt,coalesce(a.username,'Former member') AS username FROM chroma_chat c LEFT JOIN accounts a ON a.id=c.user_id ORDER BY c.created_at DESC,c.id DESC LIMIT 100")
   ]);
   return reply(200,{members:members.results,messages:messages.results});
  }
  return fail(405,'Method not allowed');
 }
 if(m!=='POST')return fail(405,'Method not allowed');
 let input;try{input=await body(req);}catch(e){return fail(400,e.message);}
 if(await limited(db,req,'admin:'+u.id,100))return fail(429,'Try again later');
 if(p.endsWith('/providers')){
  const {provider,action}=input;
  if(!Object.hasOwn(providers,provider)||!['set','remove'].includes(action))return fail(400,'Invalid provider action');
  await db.prepare(keySchema).run();
  if(action==='set'){
   const key=typeof input.key==='string'?input.key.trim():'';
   if(!key||key.length>512||!/^[\x21-\x7e]+$/.test(key))return fail(400,'Invalid API key');
   if(!secureStorage(env))return fail(503,'Secure key storage unavailable');
   await db.prepare('INSERT INTO chroma_provider_keys(provider,sealed,updated_at) VALUES(?,?,?) ON CONFLICT(provider) DO UPDATE SET sealed=excluded.sealed,updated_at=excluded.updated_at').bind(provider,sealKey(key,provider,env),new Date().toISOString()).run();
  }else await db.prepare('DELETE FROM chroma_provider_keys WHERE provider=?').bind(provider).run();
  await audit(db,u.username,'provider.'+action,provider);
  return reply(200,{ok:true});
 }
 if(!['delete','revoke','mute'].includes(p.split('/').at(-1)))return fail(405,'Method not allowed');
 if(typeof input.id!=='string')return fail(400,'Invalid account');
 const row=await db.prepare('SELECT record,revision FROM accounts WHERE id=?').bind(input.id).first();
 if(!row)return fail(404,'Account not found');
 const target=JSON.parse(row.record);
 if(!canManage(u,target))return fail(403,'This account is protected');
 const label=target.username+' ('+target.id+')';
 if(p.endsWith('/delete')){
  if(input.confirm!==target.username)return fail(400,'Confirm the exact username');
  const [result]=await db.batch([
   db.prepare('DELETE FROM accounts WHERE id=? AND revision=?').bind(target.id,row.revision),
   db.prepare('DELETE FROM chroma_mentions WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=?)').bind(target.id,target.id),
   db.prepare('DELETE FROM chroma_inbox_read WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=?)').bind(target.id,target.id)
  ]);
  if(!result.meta.changes)return fail(409,'Account changed; refresh');
  await audit(db,u.username,'account.delete',label);
 }else if(p.endsWith('/revoke')){
  await db.prepare('DELETE FROM sessions WHERE user_id=?').bind(target.id).run();
  await audit(db,u.username,'account.revoke',label);
 }else{
  if(![0,15,60,1440,10080].includes(input.minutes))return fail(400,'Invalid mute duration');
  const next={...target,mutedUntil:input.minutes?Date.now()+input.minutes*60000:0};
  const result=await db.prepare('UPDATE accounts SET record=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(next),target.id,row.revision).run();
  if(!result.meta.changes)return fail(409,'Account changed; refresh');
  await audit(db,u.username,input.minutes?'chat.mute:'+input.minutes+'m':'chat.unmute',label);
 }
 return reply(200,{ok:true});
}
