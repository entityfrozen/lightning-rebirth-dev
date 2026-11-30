import {createHash} from 'node:crypto';
import {APP_ORIGIN,isBrowserOrigin,publicAddress} from '../public/browser-policy.js';

const root='/browser-lab/';
const MAX_BYTES=6*1024*1024;
const policy={
 'Cache-Control':'no-store',
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; frame-src 'self'; worker-src 'self'; frame-ancestors "+APP_ORIGIN+"; base-uri 'none'; form-action 'none'"
};
const error=(status,message)=>new Response(message,{status,headers:policy});
export const ticketSchema='CREATE TABLE IF NOT EXISTS browser_tickets (hash TEXT PRIMARY KEY, session_hash TEXT NOT NULL, expires INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0)';
export const ticketHash=value=>createHash('sha256').update(value).digest('hex');
export async function consume(db,ticket){
 if(!/^[A-Za-z0-9_-]{43}$/.test(ticket||''))return false;
 const now=Date.now();
 const result=await db.prepare("UPDATE browser_tickets SET uses=uses+1 WHERE hash=? AND expires>? AND uses<600 AND EXISTS (SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.hash=browser_tickets.session_hash AND s.expires>? AND coalesce(json_extract(a.record,'$.enabled'),1)=1 AND coalesce(json_extract(a.record,'$.approved'),1)=1 AND coalesce(json_extract(a.record,'$.reviewStatus'),'')!='rejected' AND (json_extract(a.record,'$.expiresAt') IS NULL OR json_extract(a.record,'$.expiresAt')>?)) RETURNING hash").bind(ticketHash(ticket),now,now,now).first();
 return !!result;
}
async function boundedBody(response){
 if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('Response too large');
 if(!response.body)return null;
 const reader=response.body.getReader();
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw Error('Response too large');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 return new Blob(chunks);
}
export async function relay(req,authorize,fetcher=fetch){
 const url=new URL(req.url);
 if(req.method!=='POST'||req.headers.get('origin')!==url.origin)return error(403,'Invalid relay request');
 const dest=publicAddress(url.searchParams.get('url'),true);
 if(!dest)return error(403,'Destination is not enabled');
 const method=req.headers.get('x-chroma-method')||'GET';
 if(!['GET','HEAD'].includes(method))return error(405,'Read-only browsing');
 const ticket=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization')||'')?.[1];
 if(!ticket||!await authorize(ticket))return error(401,'Browser session expired; reload the tab');
 try{
  // Never forward the Chroma cookie, authorization, or caller-provided host headers.
  const headers=new Headers({Accept:req.headers.get('x-chroma-accept')||'*/*'});
  const response=await fetcher(dest.href,{method,headers,redirect:'manual',signal:AbortSignal.timeout(15000)});
  const location=response.headers.get('location');
  const redirect=[301,302,303,307,308].includes(response.status);
  let next=null;
  if(redirect&&location){
   try{next=new URL(location,dest);}catch{return error(502,'Website returned an invalid redirect');}
   if(!publicAddress(next.href,true)){
    const host=/^[a-z0-9.-]{1,120}$/i.test(next.hostname)?next.hostname:'another address';
    const reason=next.hostname==='consent.google.com'?' (consent page)':next.hostname==='accounts.google.com'?' (sign-in page)':(['www.google.com','google.com'].includes(next.hostname)&&next.pathname.startsWith('/sorry'))?' (verification page)':'';
    return error(403,'Redirect is outside the enabled sites: '+host+reason);
   }
  }
  const allowed=['content-type','cache-control','location','content-language','content-range','accept-ranges','etag','last-modified','content-security-policy','x-frame-options'];
  const rawHeaders=[...response.headers].filter(([name])=>allowed.includes(name)&&(name!=='location'||next)).map(([name,value])=>[name,name==='location'?next.href:value]);
  const metadata=encodeURIComponent(JSON.stringify({status:response.status,statusText:response.statusText,headers:rawHeaders}));
  if(metadata.length>12000)return error(502,'Upstream headers too large');
  const data=await boundedBody(response);
  return new Response(data,{headers:{...policy,'Content-Type':'application/octet-stream','X-Chroma-Response':metadata}});
 }catch{return error(502,'Upstream unavailable or response too large');}
}
export async function browserLab(req,assets,db,fetcher=fetch){
 const url=new URL(req.url);
 if(!isBrowserOrigin(url.origin))return error(404,'Not found');
 if(url.pathname===root+'relay')return relay(req,ticket=>consume(db,ticket),fetcher);
 if(req.method!=='GET')return error(405,'Method not allowed');
 if(url.pathname==='/')return Response.redirect(new URL(root,url),302);
 if(url.pathname==='/browser-policy.js')return assets.fetch(req);
 if(!/^\/browser-lab\/(?:index\.html|lab\.js|lab\.css|sw\.js|vendor\/(?:scramjet\.js|scramjet\.wasm|controller\.(?:api|sw|inject)\.js))?$/.test(url.pathname))return error(404,'Not found');
 if(url.pathname===root+'index.html')return Response.redirect(new URL(root,url),302);
 const response=await assets.fetch(req);
 const h=new Headers(response.headers);
 for(const [key,value] of Object.entries(policy))h.set(key,value);
 h.delete('Set-Cookie');h.delete('X-Frame-Options');
 if(url.pathname===root+'sw.js')h.set('Service-Worker-Allowed',root);
 return new Response(response.body,{status:response.status,headers:h});
}
