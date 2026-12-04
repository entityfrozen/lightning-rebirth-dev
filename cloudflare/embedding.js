import {APP_ORIGIN,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN} from '../public/browser-policy.js';
const schema="CREATE TABLE IF NOT EXISTS chroma_embed_origins (origin TEXT PRIMARY KEY)";
export function normalizeEmbedOrigin(value){
 if(typeof value!=='string'||value.length>300)return null;
 try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||!u.hostname.includes('.')||u.hostname.endsWith('.'))return null;
  if(!/^[a-z0-9.-]+$/.test(u.hostname)||/^\d+(?:\.\d+){3}$/.test(u.hostname))return null;
  return u.origin;
 }catch{return null;}
}
export async function getEmbedOrigins(db){
 if(!db)return [];
 await db.prepare(schema).run();
 const {results}=await db.prepare('SELECT origin FROM chroma_embed_origins ORDER BY origin LIMIT 20').all();
 return results.map(row=>normalizeEmbedOrigin(row.origin)).filter(Boolean);
}
export async function embedOriginsSafe(db){try{return await getEmbedOrigins(db);}catch{return [];}}
export function framePolicy(policy,origins=[],{runtime=false,publicEmbed=false}={}){
 if(publicEmbed)return policy.split(';').map(part=>part.trim()).filter(part=>part&&!/^frame-ancestors(?:\s|$)/i.test(part)).join('; ');
 const allowed=[...new Set([...(runtime?[APP_ORIGIN,PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN]:[]),...origins.map(normalizeEmbedOrigin).filter(Boolean)])];
 return policy.replace(/(?:^|;\s*)frame-ancestors\s+[^;]+/i,match=>(match.startsWith(';')?'; ':'')+'frame-ancestors '+(allowed.length?allowed.join(' '):"'none'"));
}
export async function appAsset(req,env){
 const res=await env.ASSETS.fetch(req);
 const path=new URL(req.url).pathname;
 if(!res.headers.get('Content-Type')?.includes('text/html')&&path!=='/'&&path!=='/index.html')return res;
 const headers=new Headers(res.headers);
 const policy=headers.get('Content-Security-Policy');
 if(policy)headers.set('Content-Security-Policy',framePolicy(policy,[],{publicEmbed:true}));
 headers.delete('X-Frame-Options');
 headers.set('Cache-Control','no-store');
 return new Response(res.body,{status:res.status,statusText:res.statusText,headers});
}
export async function manageEmbed(req,env,url,user,{reply,fail,body,limited,audit}){
 if(url.pathname!=='/api/admin/embedding')return null;
 if(!user)return fail(401,'Sign in required');
 if(user.role!=='admin')return fail(403,'Not authorized');
 if(req.method==='GET')return reply(200,{origins:await getEmbedOrigins(env.DB)});
 if(req.method!=='POST')return fail(405,'Method not allowed');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 let input;try{input=await body(req,2048);}catch(e){return fail(400,e.message);}
 const origin=normalizeEmbedOrigin(input.origin);
 if(!origin||!['add','remove'].includes(input.action))return fail(400,'Enter an exact HTTPS origin, without a path or wildcard.');
 if(await limited(env.DB,req,'embedding:'+user.id,30))return fail(429,'Try again later');
 await getEmbedOrigins(env.DB);
 if(input.action==='add'){
  const r=await env.DB.prepare('INSERT OR IGNORE INTO chroma_embed_origins(origin) SELECT ? WHERE (SELECT count(*) FROM chroma_embed_origins)<20').bind(origin).run();
  if(!r.meta.changes&&!(await getEmbedOrigins(env.DB)).includes(origin))return fail(409,'Maximum 20 embed origins');
 }else await env.DB.prepare('DELETE FROM chroma_embed_origins WHERE origin=?').bind(origin).run();
 await audit(env.DB,user.username,'embed.'+input.action,origin);
 return reply(200,{origins:await getEmbedOrigins(env.DB)});
}
export const embeddedRequest=req=>req.headers.get('X-Chroma-Embed')==='1';
export function sessionCookieFor(token,embedded=false,clear=false){
 const name=embedded?'__Host-chroma_embed':'lightning_session';
 return name+'='+token+'; Path=/; HttpOnly; Secure; SameSite='+(embedded?'None; Partitioned':'Lax')+'; Max-Age='+(clear?0:2592000);
}
export function requestToken(req){
 const cookies=req.headers.get('cookie')||'';
 const standard=/(?:^|;\s*)lightning_session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(cookies)?.[1];
 const embedded=/(?:^|;\s*)__Host-chroma_embed=([A-Za-z0-9_-]{43})(?:;|$)/.exec(cookies)?.[1];
 return embeddedRequest(req)?embedded:standard||embedded;
}

// Native image requests may lack the custom header. Identify partitioned
// sessions independently of the header for sensitive owner-only operations.
export function embeddedSession(req){
 const selected=requestToken(req),cookies=req.headers.get('cookie')||'';
 const embedded=/(?:^|;\s*)__Host-chroma_embed=([A-Za-z0-9_-]{43})(?:;|$)/.exec(cookies)?.[1];
 return !!selected&&selected===embedded;
}
// Embedding changes cookie selection, not account authorization. The user
// must come from a verified session and the current database account record.
export function sessionUser(_req,user){return user;}
