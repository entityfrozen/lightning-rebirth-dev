import {framePolicy} from './embedding.js';
import {createHash} from 'node:crypto';
import {APP_ORIGIN,isBrowserOrigin,allowedHost} from '../public/browser-policy.js';
import {handleWispUpgrade} from './interstellar-wisp.js';
const hash=value=>createHash('sha256').update(value).digest('hex');
export const browserSchema='CREATE TABLE IF NOT EXISTS browser_tickets (hash TEXT PRIMARY KEY, session_hash TEXT NOT NULL, expires INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0)';
export const browserTicketHash=hash;
export async function consumeBrowserTicket(db,ticket,now=Date.now()){
 if(!/^[A-Za-z0-9_-]{43}$/.test(ticket||''))return false;
 return Boolean(await db.prepare("UPDATE browser_tickets SET uses=uses+1 WHERE hash=? AND expires>? AND uses<8 AND EXISTS (SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.hash=browser_tickets.session_hash AND s.expires>? AND coalesce(json_extract(a.record,'$.enabled'),1)=1 AND coalesce(json_extract(a.record,'$.approved'),1)=1 AND coalesce(json_extract(a.record,'$.reviewStatus'),'')!='rejected' AND (json_extract(a.record,'$.expiresAt') IS NULL OR json_extract(a.record,'$.expiresAt')>?)) RETURNING hash").bind(hash(ticket),now,now,now).first());
}
export const browserHttpSchema='CREATE TABLE IF NOT EXISTS browser_http_quota (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL, calls INTEGER NOT NULL)';
// Separate bounded allowance for anonymous Taisei resource requests.
// All other HTTP calls retain the original 256-request ceiling.
export async function consumeHttpTicket(db,ticket,now=Date.now(),gameAsset=false){
 if(!/^[A-Za-z0-9_-]{43}$/.test(ticket||''))return false;
 return Boolean(await db.prepare("INSERT INTO browser_http_quota(hash,expires,calls) SELECT t.hash || ?,t.expires,1 FROM browser_tickets t JOIN sessions s ON s.hash=t.session_hash JOIN accounts a ON a.id=s.user_id WHERE t.hash=? AND t.expires>? AND s.expires>? AND coalesce(json_extract(a.record,'$.enabled'),1)=1 AND coalesce(json_extract(a.record,'$.approved'),1)=1 AND coalesce(json_extract(a.record,'$.reviewStatus'),'')!='rejected' AND (json_extract(a.record,'$.expiresAt') IS NULL OR json_extract(a.record,'$.expiresAt')>?) ON CONFLICT(hash) DO UPDATE SET calls=calls+1 WHERE calls<? RETURNING calls").bind(gameAsset===true?':taisei':'',hash(ticket),now,now,now,gameAsset===true?768:256).first());
}
const deny=(status,text)=>new Response(text,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'}});
const shellPolicy="default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self' wss:; frame-src 'self'; worker-src 'self' blob:; img-src 'self' data:; frame-ancestors "+APP_ORIGIN+"; base-uri 'none'; form-action 'none'";
export async function browserRuntime(req,env,{authorize=ticket=>consumeBrowserTicket(env.DB,ticket)}={}){
 const url=new URL(req.url);
 if(!isBrowserOrigin(url.origin)||env.AUTH_ENABLED!=='true')return deny(404,'Not found');
 const ticket=/^\/wisp\/([A-Za-z0-9_-]{43})\/$/.exec(url.pathname)?.[1];
 if(ticket){
  if(req.headers.get('origin')!==url.origin||req.headers.get('upgrade')?.toLowerCase()!=='websocket')return deny(403,'Invalid browser connection');
  const valid=await authorize(ticket);
  if(!valid)return deny(401,'Browser session expired');
  const {connect}=await import('cloudflare:sockets');
  return handleWispUpgrade(req,{connect,isBlockedHost:host=>!allowedHost(host)});
 }
 return serveBrowserAsset(req,env);
}
export async function serveBrowserAsset(req,env){
 const url=new URL(req.url);
 if(!isBrowserOrigin(url.origin)||env.AUTH_ENABLED!=='true')return deny(404,'Not found');
 if(req.method!=='GET'&&req.method!=='HEAD')return deny(405,'Method not allowed');
 if(!/^\/(?:browser-runtime\/(?:index\.html|runtime\.js|startup\.js|runtime\.css|sw\.js|NOTICE\.txt)?|browser-v2\/(?:index\.html|runtime\.js|native-transport\.js|sw\.js)?|browser-policy\.js|assets\/(?:scramjet2|scramjet|ultraviolet)\/[a-zA-Z0-9._-]+|baremux\/[a-zA-Z0-9._-]+|libcurl\/[a-zA-Z0-9._-]+|epoxy\/[a-zA-Z0-9._-]+)$/.test(url.pathname))return deny(404,'Not found');
 const res=await env.ASSETS.fetch(req);
 const headers=new Headers(res.headers);
 headers.delete('X-Frame-Options');headers.delete('Set-Cookie');
 headers.set('Cache-Control','no-store');const isShell=/^\/(?:browser-runtime|browser-v2)\/(?:index\.html)?$/.test(url.pathname);
 // Scramjet v1 reads inline data URLs in its worker; v2 also reads them
 // in the controller hosted by the isolated browser shell. Permit local
 // data fetches there, plus object URLs in the v2 controller. Keep remote
 // origins and script permissions unchanged.
 const isServiceWorker=/^\/(?:browser-runtime|browser-v2)\/sw\.js$/.test(url.pathname);
 const isV2ControllerShell=isShell&&url.pathname.startsWith('/browser-v2/');
 const localFetchSources=isV2ControllerShell?' data: blob:':isServiceWorker?' data:':'';
 const policy=shellPolicy.replace("connect-src 'self' wss:","connect-src 'self' wss:"+localFetchSources);
 headers.set('Content-Security-Policy',framePolicy(policy,[],{runtime:true,publicEmbed:isShell}));
 headers.set('Referrer-Policy','no-referrer');headers.set('X-Content-Type-Options','nosniff');
 if(url.pathname==='/browser-runtime/sw.js')headers.set('Service-Worker-Allowed','/uv/');
 return new Response(res.body,{status:res.status,headers});
}
