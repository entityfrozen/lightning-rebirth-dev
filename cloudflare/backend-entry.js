import {browserRuntime} from './browser-runtime.js';
import {publicHttpRequest} from './public-http.js';
import {BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';

export default {
 async fetch(request,env){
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
  if(url.pathname==='/api/public-http'){
   try{return await publicHttpRequest(request,{authorize:ticket=>env.CHROMA_AUTH.consumeHttpTicket(ticket)});}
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
