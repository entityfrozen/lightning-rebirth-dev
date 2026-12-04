import {appAsset,embeddedRequest,sessionCookieFor,requestToken,sessionUser,embeddedSession} from './embedding.js';
import {accountStateRoute} from './account-state.js';
import {privacyPolicy,privacyPolicyRoute} from './privacy-policy.js';
import {personalArtwork,personalArtworkRoute} from './personal-artwork.js';
import {faviconRoute} from './favicon.js';
import {adminRoute,audit} from './admin.js';
import {browserRuntime,browserSchema,browserHttpSchema,browserTicketHash,consumeBrowserTicket} from './browser-runtime.js';
import {APP_ORIGIN,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN,NETLIFY_BROWSER_ORIGIN,BACKEND_BROWSER_ORIGIN,isBrowserOrigin,versionOrigin} from '../public/browser-policy.js';
import {connectionsRoute} from './connections.js';
import {socialRoute} from './social.js';
import {roomsV2Route} from './rooms-v2.js';
import {gamesRoute} from './games.js';
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {decodeImage} from '../privacy-gallery.js';

const roles=['user','support_agent','moderator','community_manager','account_manager','admin'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const id=()=>randomBytes(12).toString('hex');
const active=u=>!!u&&u.enabled!==false&&u.approved!==false&&u.reviewStatus!=='rejected'&&(!u.expiresAt||Number(u.expiresAt)>Date.now());
const publicUser=u=>u?{id:u.id,username:u.username,role:u.role||'user',joinedAt:u.joinedAt}:null;
const accountRecord=u=>({...publicUser(u),enabled:u.enabled!==false,approved:u.approved!==false,status:u.reviewStatus||'approved',active:active(u),mutedUntil:Number(u.mutedUntil||0)});
const reply=(status,value,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const fail=(status,error)=>reply(status,{error});
const token=requestToken;
const parse=row=>row?JSON.parse(row.record):null;
const validPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=128;
const validName=n=>typeof n==='string'&&/^[a-zA-Z0-9_]{3,20}$/.test(n);
const derive=(p,s)=>new Promise((resolve,reject)=>scrypt(p,s,64,(e,k)=>e?reject(e):resolve(k)));
async function verify(u,p){
 if(typeof p!=='string'||p.length>128)return false;
 const [salt,hex]=u.passwordHash?.startsWith('scrypt$')?u.passwordHash.split('$').slice(1):[u.salt,u.hash];
 if(typeof salt!=='string'||typeof hex!=='string'||!/^[a-f0-9]{128}$/i.test(hex))return false;
 return timingSafeEqual(Buffer.from(hex,'hex'),await derive(p,salt));
}
async function setPassword(u,p){u.salt=randomBytes(16).toString('hex');u.hash=(await derive(p,u.salt)).toString('hex');delete u.passwordHash;}
async function body(req,max=16000){
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw Error('JSON required');
 const reader=req.body?.getReader();if(!reader)throw Error('Missing body');
 let size=0;const decoder=new TextDecoder();let text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('Request too large');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
 const b=JSON.parse(text);if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid request');return b;
}
async function limited(db,req,action,max){
 const key=hash((req.headers.get('CF-Connecting-IP')||'unknown')+':'+action),bucket=Math.floor(Date.now()/600000);
 const r=await db.prepare('INSERT INTO rate_limits(key,bucket,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN bucket=excluded.bucket THEN count+1 ELSE 1 END,bucket=excluded.bucket RETURNING count').bind(key,bucket).first();
 return r.count>max;
}
async function current(db,req){
 const t=token(req);if(!t)return null;
 const row=await db.prepare('SELECT a.record FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.hash=? AND s.expires>?').bind(hash(t),Date.now()).first();
 const u=parse(row);return active(u)?u:null;
}
async function gallery(db,admin,userId){
 const results=await db.batch([db.prepare('SELECT image_id FROM privacy_selection WHERE singleton=1'),db.prepare('SELECT id,name FROM artwork ORDER BY rowid')]);
 const selected=results[0].results[0]?.image_id??null;
 const policy=await privacyPolicy(db);
 return {selected,policy,personal:await personalArtwork(db,userId),images:results[1].results.filter(x=>admin||x.id===selected).map(x=>({...x,url:'/api/privacy/image/'+x.id}))};
}
// Netlify is an explicit cutover, not a best-effort preference.
function browserHost(env){
 if(env.CHROMA_BROWSER_BACKEND==='true')return 'backend';
 if(env.CHROMA_BROWSER_NETLIFY!=='true')return 'cloudflare';
 return /^[A-Za-z0-9_-]{43,128}$/.test(env.CHROMA_BROWSER_BRIDGE_SECRET||'')?'netlify':'unavailable';
}
async function route(req,env,url){
 const db=env.DB,p=url.pathname,m=req.method;
 if(p==='/api/health'&&m==='GET'){await db.prepare('SELECT id FROM accounts LIMIT 1').first();return reply(200,{ok:true,mode:'staging',authEnabled:env.AUTH_ENABLED==='true',browserHost:browserHost(env)});}
 // Keep public authentication disabled until a disposable account passes runtime tests.
 if(env.AUTH_ENABLED!=='true')return fail(503,'Chroma Cloudflare staging: accounts are not enabled yet.');
 // The browser host receives only the ticket verdict, never account records.
 if(p==='/api/browser/consume'){
  if(m!=='POST'||url.origin!==APP_ORIGIN||env.CHROMA_BROWSER_NETLIFY!=='true')return fail(404,'Not found');
  const secret=env.CHROMA_BROWSER_BRIDGE_SECRET;
  if(!/^[A-Za-z0-9_-]{43,128}$/.test(secret||''))return fail(503,'Browser bridge unavailable');
  const auth=req.headers.get('authorization')||'';
  if(!timingSafeEqual(Buffer.from(hash(auth),'hex'),Buffer.from(hash('Bearer '+secret),'hex')))return fail(403,'Not authorized');
  let input;try{input=await body(req,512);}catch{return fail(400,'Invalid ticket');}
  return await consumeBrowserTicket(db,input.ticket)?reply(200,{ok:true}):fail(401,'Browser session expired');
 }
 const u=sessionUser(req,await current(db,req)),admin=u?.role==='admin';
 // Keep irreversible owner-only account removal outside external frames.
 const owner=admin&&typeof env.CHROMA_OWNER_ID==='string'&&env.CHROMA_OWNER_ID===u.id&&!embeddedRequest(req)&&!embeddedSession(req);
 const faviconResponse=await faviconRoute(req,env,url,u,{reply,fail,body,limited});if(faviconResponse)return faviconResponse;
 const personalResponse=await personalArtworkRoute(req,env,url,u,{reply,fail,body,limited});if(personalResponse)return personalResponse;
 const policyResponse=await privacyPolicyRoute(req,env,url,u,{reply,fail,body,limited});if(policyResponse)return policyResponse;
 const accountState=await accountStateRoute(req,env,url,u,{reply,fail,body,limited});if(accountState)return accountState;
 const management=await adminRoute(req,env,url,u,{reply,fail,body,limited,id});if(management)return management;
 const connections=await connectionsRoute(req,env,url,u,{reply,fail,body,limited,id});if(connections)return connections;
 const social=await socialRoute(req,env,url,u,{reply,fail,body,limited,id});if(social)return social;
 const rooms=await roomsV2Route(req,env,url,u,{reply,fail,body,limited,id});if(rooms)return rooms;
 const games=await gamesRoute(req,env,url,u,{reply,fail,body,limited,id});if(games)return games;
 if(m==='GET'){
  if(p==='/api/me')return reply(200,{user:publicUser(u)});
  if(!u)return fail(401,'Sign in required');
  if(p==='/api/privacy/gallery')return reply(200,await gallery(db,admin,u.id));
  if(/^\/api\/privacy\/image\/[a-f0-9]{24}$/.test(p)){
   const row=await db.prepare('SELECT data FROM artwork WHERE id=? AND (?=1 OR id=(SELECT image_id FROM privacy_selection WHERE singleton=1))').bind(p.split('/').at(-1),admin?1:0).first();
   if(!row)return fail(404,'Image not found');
   const {type,bytes}=decodeImage(row.data);return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
  }
  if(p==='/api/admin/accounts'||p==='/api/admin/accounts/pending'){
   const pending=p.endsWith('/pending');if(!admin&&!(pending&&u.role==='account_manager'))return fail(403,'Not authorized');
   const rows=(await db.prepare(pending?"SELECT record FROM accounts WHERE json_extract(record,'$.approved')=0 AND coalesce(json_extract(record,'$.reviewStatus'),'')!='rejected' AND coalesce(json_extract(record,'$.role'),'user')='user'":"SELECT record FROM accounts ORDER BY username").all()).results.map(parse);
   return reply(200,pending?{accounts:rows.map(publicUser)}:{accounts:rows.map(accountRecord),roles,canRemoveAdmin:owner});
  }
  return fail(404,'Not found');
 }
 if(m!=='POST')return fail(405,'Method not allowed');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 let b;try{b=await body(req,p==='/api/admin/privacy/gallery'?710000:16000);}catch(e){return fail(400,e.message);}
 if(p==='/api/browser/session'){
  if(!u)return fail(401,'Sign in required');
  const host=browserHost(env);
  if(host==='unavailable')return fail(503,'Netlify browser unavailable: the server bridge secret is missing or invalid. Contact the administrator.');
  const origin=host==='backend'?BACKEND_BROWSER_ORIGIN:host==='netlify'?NETLIFY_BROWSER_ORIGIN:versionOrigin(env.VERSION?.id);if(!origin)return fail(503,'Browser runtime not available');
  if(await limited(db,req,'browser:'+u.id,8))return fail(429,'Too many browser sessions');
  const ticket=randomBytes(32).toString('base64url'),now=Date.now();
  await db.prepare(browserSchema).run();
  await db.prepare(browserHttpSchema).run();
  await db.prepare('DELETE FROM browser_http_quota WHERE expires<=?').bind(now).run();
  await db.prepare('DELETE FROM browser_tickets WHERE expires<=?').bind(now).run();
  await db.prepare('INSERT INTO browser_tickets(hash,session_hash,expires) VALUES(?,?,?)').bind(browserTicketHash(ticket),hash(token(req)),now+600000).run();
  return reply(200,{origin,ticket});
 }
 if(p==='/api/register'){
  if(await limited(db,req,'register',7))return fail(429,'Try again later');
  const name=typeof b.username==='string'?b.username.trim():'';
  if(!validName(name)||!validPassword(b.password))return fail(400,'Use 3–20 letters, numbers or underscores and an 8–128 character password.');
  const testRegistration=env.CHROMA_V12_TEST==='true'&&url.origin===PAGES_APP_ORIGIN;
  const record={id:id(),username:name,joinedAt:new Date().toISOString(),role:'user',enabled:true,approved:testRegistration,reviewStatus:testRegistration?'approved':'pending'};
  await setPassword(record,b.password);
  const result=await db.prepare('INSERT OR IGNORE INTO accounts(id,username,record) VALUES(?,?,?)').bind(record.id,name,JSON.stringify(record)).run();
  if(!result.meta.changes)return fail(409,'Username is taken');
  return reply(testRegistration?201:202,{ok:true,status:testRegistration?'approved':'pending'});
 }
 if(p==='/api/login'){
  if(await limited(db,req,'login',15))return fail(429,'Try again later');
  const name=typeof b.username==='string'?b.username.trim():'';
  const row=await db.prepare('SELECT record,revision FROM accounts WHERE username=?').bind(name).first(),found=parse(row);
  if(!found||!await verify(found,b.password))return fail(401,'Incorrect username or password');
  if(!active(found))return fail(403,'Account awaiting approval, disabled or expired.');
  const t=randomBytes(32).toString('base64url');
  const result=await db.prepare('INSERT INTO sessions(hash,user_id,expires) SELECT ?,id,? FROM accounts WHERE id=? AND revision=?').bind(hash(t),Date.now()+2592000000,found.id,row.revision).run();
  if(!result.meta.changes)return fail(409,'Account changed; try signing in again');
  return reply(200,{user:publicUser(sessionUser(req,found))},{'Set-Cookie':sessionCookieFor(t,embeddedRequest(req))});
 }
 if(p==='/api/logout'){
  const t=token(req);if(t)await db.prepare('DELETE FROM sessions WHERE hash=?').bind(hash(t)).run();
  return reply(200,{ok:true},{'Set-Cookie':sessionCookieFor('',embeddedRequest(req),true)});
 }
 if(!u)return fail(401,'Sign in required');
 if(p==='/api/admin/privacy/gallery'){
  if(!admin)return fail(403,'Administrator required');
  if(await limited(db,req,'gallery:'+u.id,30))return fail(429,'Try again later');
  if(b.action==='add'){
   let img;try{img=decodeImage(b.data);}catch(e){return fail(400,e.message);}
   const imageId=id(),name=typeof b.name==='string'?b.name.trim().slice(0,80):'';
   try{await db.batch([db.prepare('INSERT INTO artwork(id,name,data) VALUES(?,?,?)').bind(imageId,name||'Untitled image',img.data),db.prepare('UPDATE privacy_selection SET image_id=? WHERE singleton=1').bind(imageId)]);}catch{return fail(409,'Could not add artwork; maximum six images');}
  }else if(b.action==='select'){
   if(b.id!==null&&typeof b.id!=='string')return fail(400,'Invalid image');
   const r=await db.prepare('UPDATE privacy_selection SET image_id=? WHERE singleton=1 AND (? IS NULL OR EXISTS(SELECT 1 FROM artwork WHERE id=?))').bind(b.id,b.id,b.id).run();
   if(!r.meta.changes)return fail(404,'Image not found');
  }else if(b.action==='remove'){
   if(typeof b.id!=='string')return fail(400,'Invalid image');
   await db.prepare('DELETE FROM artwork WHERE id=?').bind(b.id).run();
  }else return fail(400,'Unknown action');
  return reply(200,await gallery(db,true,u.id));
 }
 if(p==='/api/admin/owner/remove-admin'){
  if(!owner)return fail(403,'Owner access required');
  if(typeof b.id!=='string'||b.id===u.id)return fail(403,'The owner account is protected');
  if(await limited(db,req,'owner-remove:'+u.id,5))return fail(429,'Try again later');
  const actor=await db.prepare('SELECT record,revision FROM accounts WHERE id=?').bind(u.id).first();
  const verified=parse(actor);
  if(!active(verified)||verified.role!=='admin'||!await verify(verified,b.password))return fail(403,'Owner password confirmation failed');
  const row=await db.prepare('SELECT record,revision FROM accounts WHERE id=?').bind(b.id).first(),target=parse(row);
  if(!target||target.role!=='admin')return fail(404,'Administrator not found');
  if(b.confirm!==target.username)return fail(400,'Confirm the exact username');
  // The owner must still be the same active administrator at the moment of
  // deletion. The target's revision and administrator role must also match.
  const [result]=await db.batch([
   db.prepare("DELETE FROM accounts WHERE id=? AND id<>? AND revision=? AND json_extract(record,'$.role')='admin' AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.revision=? AND json_extract(a.record,'$.role')='admin' AND coalesce(json_extract(a.record,'$.enabled'),1)=1 AND coalesce(json_extract(a.record,'$.approved'),1)=1 AND coalesce(json_extract(a.record,'$.reviewStatus'),'')!='rejected' AND (coalesce(json_extract(a.record,'$.expiresAt'),0)=0 OR json_extract(a.record,'$.expiresAt')>?))").bind(target.id,u.id,row.revision,u.id,actor.revision,Date.now()),
   db.prepare('DELETE FROM chroma_mentions WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=?)').bind(target.id,target.id),
   db.prepare('DELETE FROM chroma_inbox_read WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=?)').bind(target.id,target.id)
  ]);
  if(!result.meta.changes)return fail(409,'Account changed; refresh and try again');
  await audit(db,u.username,'owner.admin.remove',target.username+' ('+target.id+')');
  return reply(200,{ok:true});
 }
 if(p==='/api/admin/accounts/decision'||p==='/api/admin/accounts/update'){
  const decision=p.endsWith('/decision');if(!admin&&!(decision&&u.role==='account_manager'))return fail(403,'Not authorized');
  if(typeof b.id!=='string')return fail(400,'Invalid account');
  const row=await db.prepare('SELECT record,revision FROM accounts WHERE id=?').bind(b.id).first(),target=parse(row);
  if(!target)return fail(404,'Account not found');
  if(!decision&&target.role==='admin')return fail(403,'Administrator accounts are protected');
  const next={...target};let revoke=false;
  if(decision){
   if(target.approved!==false||target.reviewStatus==='rejected'||(target.role&&target.role!=='user'))return fail(409,'Not a pending user');
   if(!['approve','reject'].includes(b.action))return fail(400,'Invalid decision');
   next.approved=b.action==='approve';next.reviewStatus=next.approved?'approved':'rejected';next.reviewedAt=new Date().toISOString();next.reviewedBy=u.id;revoke=!next.approved;
  }else{
   if(Object.hasOwn(b,'username')){if(!validName(b.username))return fail(400,'Invalid username');next.username=b.username;}
   if(Object.hasOwn(b,'role')){if(target.approved===false&&b.role!=='user')return fail(400,'Approve the account before assigning a staff role');if(!roles.includes(b.role))return fail(400,'Invalid role');next.role=b.role;revoke=true;}
   if(Object.hasOwn(b,'enabled')){if(typeof b.enabled!=='boolean')return fail(400,'Invalid status');next.enabled=b.enabled;}
   // Prevent an administrator from being demoted or disabled through the staging API.
   if(target.role==='admin'&&(next.role!=='admin'||!active(next)))return fail(400,'Keep administrator accounts active');
   if(Object.hasOwn(b,'password')){if(!validPassword(b.password))return fail(400,'Password must be 8–128 characters');await setPassword(next,b.password);revoke=true;}
   revoke||=!active(next);
  }
  try{
   const statements=[db.prepare('UPDATE accounts SET username=?,record=?,revision=revision+1 WHERE id=? AND revision=?').bind(next.username,JSON.stringify(next),target.id,row.revision)];
   if(revoke)statements.push(db.prepare('DELETE FROM sessions WHERE user_id=? AND changes()=1').bind(target.id));
   const [result]=await db.batch(statements);if(!result.meta.changes)return fail(409,'Account changed; retry');
  }catch{return fail(409,'Could not update account; username may be taken');}
  await audit(db,u.username,decision?'account.'+b.action:'account.update',target.username+' ('+target.id+')');
  return reply(200,decision?{ok:true}:{account:accountRecord(next)});
 }
 return fail(404,'Not found');
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.origin===BACKEND_BROWSER_ORIGIN)return fail(404,'Not found');
 if(isBrowserOrigin(url.origin)){try{return await browserRuntime(req,env);}catch{return fail(503,'Browser runtime unavailable');}}
 if(/^\/(?:browser-runtime\/|browser-v2\/|uv\/|wisp\/|baremux\/|libcurl\/|epoxy\/|assets\/(?:scramjet2|scramjet|ultraviolet)\/)/.test(url.pathname))return fail(404,'Not found');
 if(url.hostname.endsWith('.perissological.workers.dev')&&url.origin!==APP_ORIGIN)return new Response('Not found',{status:404});
 if([PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN].includes(url.origin)&&!url.pathname.startsWith('/api/'))return fail(404,'Not found');
 if(url.pathname==='/login')return Response.redirect(new URL('/',url),302);
 if(!url.pathname.startsWith('/api/'))return appAsset(req,env);
 try{return await route(req,env,url);}catch{return fail(503,'Chroma database or runtime unavailable');}
}};
