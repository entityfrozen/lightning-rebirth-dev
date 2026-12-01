import {iconLibraryRoute} from './icon-library.js';
import {faviconDomain,normalizeTabIcon} from '../public/tab-appearance.js';
// Only contact a fixed favicon service and its known image CDN. Never fetch a
// user-supplied URL or forward client cookies, credentials, or request headers.
export async function lookupFavicon(domain,fetcher=fetch){
 const host=faviconDomain(domain);if(!host)throw Error('Enter a public website domain or URL.');
 let url=new URL('https://www.google.com/s2/favicons');url.searchParams.set('domain',host);url.searchParams.set('sz','64');
 const signal=AbortSignal.timeout(7000);
 for(let i=0;i<3;i++){
  const response=await fetcher(url.href,{redirect:'manual',signal,headers:{Accept:'image/png'}});
  if([301,302,303,307,308].includes(response.status)){
   const location=response.headers.get('location');await response.body?.cancel();if(!location)break;
   const next=new URL(location,url);
   if(next.protocol!=='https:'||next.username||next.password||next.port||!/^t[0-3]\.gstatic\.com$/.test(next.hostname)||next.pathname!=='/faviconV2')break;
   url=next;continue;
  }
  if(!response.ok||!/^image\/png(?:;|$)/i.test(response.headers.get('content-type')||'')){await response.body?.cancel();break;}
  if(Number(response.headers.get('content-length'))>49152){await response.body?.cancel();break;}
  const reader=response.body?.getReader();if(!reader)break;
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>49152)throw Error('Favicon is too large.');chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  const icon=normalizeTabIcon('data:image/png;base64,'+Buffer.concat(chunks).toString('base64'));
  if(icon)return {domain:host,icon};
  break;
 }
 throw Error('No usable favicon found. Try another domain or upload a PNG.');
}
export async function faviconRoute(req,env,url,user,{reply,fail,body,limited}){
 if(url.pathname==='/api/account/icon-library')return iconLibraryRoute(req,env,url,user,{reply,fail,body,limited});
 if(url.pathname!=='/api/account/favicon')return null;
 if(!user)return fail(401,'Sign in required');
 if(req.method!=='POST')return fail(405,'Method not allowed');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 let input;try{input=await body(req,4096);}catch(e){return fail(400,e.message);}
 const domain=faviconDomain(input.domain);if(!domain)return fail(400,'Enter a public website domain or URL.');
 if(await limited(env.DB,req,'favicon:'+user.id,25))return fail(429,'Too many lookups. Try again later.');
 try{return reply(200,await lookupFavicon(domain));}catch{return fail(502,'No usable favicon found. Try another domain or upload a PNG.');}
}
