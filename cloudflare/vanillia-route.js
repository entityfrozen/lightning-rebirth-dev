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
export const isVanilliaRoute=path=>[scope,scope+'/start',scope+'/launch',scope+'/launch.js',scope+'/health','/favicon','/api/icon'].includes(path);

// Match the upstream URL and Google form conventions without accepting a relay server.
export function resolveVanilliaTarget(params){
 if(params.has('url'))return params.getAll('url').length===1?publicAddress(params.get('url'),true):null;
 if(!params.has('q')||params.getAll('q').length!==1)return null;
 const search=new URL('https://www.google.com/search');
 for(const [key,value] of params){
  if(['q','hl','tbm','start','tbs','safe','num','ie','oe'].includes(key))search.searchParams.append(key,value);
 }
 return publicAddress(search.href);
}
function pageError(req,status,message){
 if(req.headers.get('sec-fetch-dest')!=='iframe')return fail(status,message);
 const safe=message.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const json=JSON.stringify({type:'chroma-vanillia-launch',state:'error',message}).replace(/</g,'\\u003c');
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>Website unavailable</title><style>body{margin:0;padding:24px;font:14px system-ui,sans-serif;color:#dedede;background:#171717}h1{font-size:19px;font-weight:550;margin:0 0 12px}p{line-height:1.6}</style><h1>Website unavailable</h1><p>'+safe+'</p><script>parent.postMessage('+json+','+JSON.stringify(APP_ORIGIN)+');</script></html>',{status,headers:{...common,'Content-Type':'text/html; charset=utf-8'}});
}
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
 if(url.pathname===scope+'/health'){
  if(req.method!=='GET')return fail(405,'Method not allowed');
  const upstream=await handler(new Request(new URL('/health',url)));
  const data=await upstream.json();
  return Response.json({ok:upstream.ok,engine:'VanilliaPXY',packageVersion:'0.4.0',runtime:data.runtime,reportedVersion:data.version},{headers:bridgeHeaders});
 }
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
 let target=resolveVanilliaTarget(url.searchParams);
 if(!target)return pageError(req,403,'Destination is not enabled');
 if(!await authorize(getTicket(req)))return pageError(req,401,'Browser session unavailable. Reload from Chroma.');
 if(url.pathname==='/api/icon'){
  const icon=new URL('/favicon',url);icon.searchParams.set('url',target.href);
  return Response.json({url:target.href,icon:icon.pathname+icon.search},{headers:common});
 }
 if(url.pathname==='/favicon'){
  target=publicAddress(new URL('/favicon.ico',target).href,true);
  if(!target)return fail(404,'Website icon unavailable');
 }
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
   if(next.error)return pageError(req,next.status||403,next.error);
   h.set('location',next.location);
  }
  // Keep account isolation and do not persist third-party credentials.
  for(const name of ['set-cookie','access-control-allow-origin','access-control-allow-credentials','service-worker-allowed','refresh'])h.delete(name);
  for(const [name,value] of Object.entries(common))h.set(name,value);
  if(upstream.status>=400&&req.headers.get('sec-fetch-dest')==='iframe')return pageError(req,upstream.status,'Website returned HTTP '+upstream.status+'. Open the original website to continue.');
  return new Response(upstream.body,{status:upstream.status,headers:h});
 }catch{return pageError(req,502,'VanilliaPXY could not reach this website');}
}
