import {browserRuntime} from './browser-runtime.js';
import {publicHttpRequest,probePublicHttp,realtimeUpgrade} from './public-http.js';
import {BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';

export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(url.origin!==BACKEND_BROWSER_ORIGIN)return new Response('Not found',{status:404});
  if(request.method==='GET'&&url.pathname==='/api/health'){
   let service=false;
   try{
    // Invalid ticket must be rejected by the private service.
    service=await env.CHROMA_AUTH.consumeTicket('invalid')===false;
   }catch{}
   return Response.json({ok:service,mode:'browser-backend',serviceBinding:service},{status:service?200:503,headers:{'Cache-Control':'no-store'}});
  }
  if(url.pathname==='/api/public-http-diagnostics'&&request.method==='GET'){
   // Restricted to a fixed public probe, never a general request relay.
   return Response.json(await probePublicHttp(),{headers:{'Cache-Control':'public, max-age=60'}});
  }
  if(url.pathname.startsWith('/api/realtime/')){
   try{return await realtimeUpgrade(request,{authorize:ticket=>env.CHROMA_AUTH.consumeTicket(ticket)});}catch{return new Response('Realtime unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(url.pathname==='/api/public-http'){
   try{return await publicHttpRequest(request,{authorize:(ticket,gameAsset)=>env.CHROMA_AUTH.consumeHttpTicket(ticket,gameAsset),cache:caches.default,waitUntil:p=>ctx.waitUntil(p)});}
   catch{return new Response('HTTP transport unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  try{
   return await browserRuntime(request,{AUTH_ENABLED:'true',ASSETS:env.CHROMA_AUTH},{
    authorize:ticket=>env.CHROMA_AUTH.consumeTicket(ticket)
   });
  }catch{
   return new Response('Browser backend unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
  }
 }
};
