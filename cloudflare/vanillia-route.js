import {handleWorkerRequest} from 'vanilliapxy/worker';
import {APP_ORIGIN,isBrowserOrigin,publicAddress} from '../public/browser-policy.js';

const scope='/vanillia';
const cookieName='__Host-chroma_vanillia';
const policy="default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob:; frame-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors "+APP_ORIGIN;
const common={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':policy};
const fail=(status,message)=>new Response(message,{status,headers:{...common,'Content-Type':'text/plain; charset=utf-8'}});
const bridgePolicy="default-src 'none'; script-src 'self'; connect-src 'self'; frame-ancestors "+APP_ORIGIN+"; base-uri 'none'; form-action 'none'";
const bridgeHeaders={...common,'Content-Security-Policy':bridgePolicy};
const bridgeHtml='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chroma browser</title><script type="module" src="/vanillia/launch.js"></script></head><body><p id="status" role="status">Starting VanilliaPXY…</p></body></html>';
export const isVanilliaRoute=path=>[scope,scope+'/start',scope+'/launch',scope+'/launch.js'].includes(path);
const getTicket=req=>new RegExp('(?:^|; *)'+cookieName+'=([A-Za-z0-9_-]{43})(?:;|$)').exec(req.headers.get('cookie')||'')?.[1];

// Handle both upstream's wrapped Location format and ordinary HTTP redirects.
// Only approved public HTTPS targets can be re-entered into the transport.
function redirectTarget(value,origin,source,redirects){
 let next,target;
 try{
  next=new URL(value,source);
  if(next.origin===origin){
   if(next.pathname!==scope)return {error:'Unexpected browser-internal redirect'};
   target=new URL(next.searchParams.get('url'));
  }else target=next;
 }catch{return {error:'Website returned an invalid redirect'};}
 const host=target.hostname.toLowerCase();
 if(['consent.google.com','consent.youtube.com'].includes(host)){
  return {error:'Google requires a privacy consent choice. Open the original website in your browser to continue.'};
 }
 if(host==='accounts.google.com'||host==='accounts.youtube.com'||(host.endsWith('.google.com')&&/^\/sorry(?:\/|$)/.test(target.pathname))){
  return {error:'Google requires sign-in or verification. Open the original website in your browser to continue.'};
 }
 if(!publicAddress(target.href,true))return {error:'Redirect destination is not enabled: '+host+'. Open the original website in your browser.'};
 if(redirects>=8)return {error:'Too many website redirects',status:508};
 const destination=new URL(scope,origin);
 destination.searchParams.set('url',target.href);
 destination.searchParams.set('__vanillia_redirects',String(redirects+1));
 return {location:destination.href};
}

export async function vanilliaRoute(req,authorize,handler=handleWorkerRequest,assets){
 const url=new URL(req.url);
 if(!isBrowserOrigin(url.origin)||!isVanilliaRoute(url.pathname))return fail(404,'Not found');
 if(url.pathname===scope+'/launch'){
  if(req.method!=='GET')return fail(405,'Method not allowed');
  return new Response(bridgeHtml,{headers:{...bridgeHeaders,'Content-Type':'text/html; charset=utf-8'}});
 }
 if(url.pathname===scope+'/launch.js'){
  if(req.method!=='GET'||!assets)return fail(404,'Not found');
  const response=await assets.fetch(req);
  return new Response(response.body,{status:response.status,headers:{...bridgeHeaders,'Content-Type':'text/javascript; charset=utf-8'}});
 }
 if(url.pathname===scope+'/start'){
  if(req.method!=='POST')return fail(405,'Browser launch requires POST');
  if(req.headers.get('origin')!==url.origin)return fail(403,'Browser launch must come from its own isolated origin');
  if(req.headers.has('sec-fetch-site')&&req.headers.get('sec-fetch-site')!=='same-origin')return fail(403,'Browser launch must be same-origin');
  if(!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return fail(415,'Browser launch requires form-encoded data');
  const size=Number(req.headers.get('content-length')||0);
  if(size>6000)return fail(413,'Launch too large');
  const text=await req.text();if(text.length>6000)return fail(413,'Launch too large');
  const form=new URLSearchParams(text),target=publicAddress(form.get('url')),ticket=form.get('ticket');
  if(!target)return fail(403,'Destination is not enabled');
  if(!await authorize(ticket))return fail(401,'Browser session expired');
  const location=new URL(scope,url);location.searchParams.set('url',target.href);
  return Response.json({location:location.pathname+location.search},{headers:{...bridgeHeaders,'Set-Cookie':cookieName+'='+ticket+'; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age=900'}});
 }
 if(!['GET','HEAD'].includes(req.method))return fail(405,'Read-only browsing');
 const target=publicAddress(url.searchParams.get('url'),true);
 if(!target)return fail(403,'Destination is not enabled');
 if(!await authorize(getTicket(req)))return fail(401,'Browser session unavailable. Reload from Chroma.');
 // Rebuild the request rather than forwarding app cookies, bearer tokens or arbitrary parameters.
 const destination=new URL(scope,url);
 destination.searchParams.set('url',target.href);
 const redirects=Number(url.searchParams.get('__vanillia_redirects')||0);
 if(!Number.isInteger(redirects)||redirects<0||redirects>8)return fail(508,'Too many redirects');
 destination.searchParams.set('__vanillia_redirects',String(redirects));
 const headers=new Headers();
 for(const name of ['accept','accept-language','user-agent']){const value=req.headers.get(name);if(value)headers.set(name,value);}
 try{
  const upstream=await handler(new Request(destination,{method:req.method,headers}));
  const h=new Headers(upstream.headers);
  const location=h.get('location');
  if(location){
   const next=redirectTarget(location,url.origin,target,redirects);
   if(next.error)return fail(next.status||403,next.error);
   h.set('location',next.location);
  }
  // Keep account isolation and do not persist third-party credentials.
  for(const name of ['set-cookie','access-control-allow-origin','access-control-allow-credentials','service-worker-allowed','refresh'])h.delete(name);
  for(const [name,value] of Object.entries(common))h.set(name,value);
  return new Response(upstream.body,{status:upstream.status,headers:h});
 }catch{return fail(502,'VanilliaPXY could not reach this website');}
}
