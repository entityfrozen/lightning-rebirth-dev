import {allowedAddress,BACKEND_BROWSER_ORIGIN} from '../browser-policy.js';

const accepted=new Set(['accept','accept-language','range','if-none-match','if-modified-since','if-range','user-agent']);
const browserHeaders=new Set(['host','connection','accept-encoding','content-length','origin','referer','dnt','upgrade-insecure-requests','priority','cache-control','pragma','sec-fetch-site','sec-fetch-mode','sec-fetch-dest','sec-fetch-user','sec-ch-ua','sec-ch-ua-mobile','sec-ch-ua-platform']);
const nativeFetch=globalThis.fetch.bind(globalThis);

export function publicRequest(remote,method,body,headers){
 if(!['GET','HEAD'].includes(method)||body!=null||!allowedAddress(String(remote))||new URL(remote).protocol!=='https:')return null;
 const forwarded=[];
 for(const [name,value] of headers||[]){
  const key=name.toLowerCase();
  if(accepted.has(key))forwarded.push([key,value]);
  else if(value&&!browserHeaders.has(key))return null; // cookies, authorization and custom credentials stay on Wisp
 }
 return {url:String(remote),method,headers:forwarded};
}

// Implements the official ProxyTransport interface, retaining the underlying
// transport for WebSockets, credentials and request methods with a body.
export class NativeHttpTransport{
 constructor(inner,ticket,{send=nativeFetch}={}){this.inner=inner;this.ticket=ticket;this.send=send;}
 get ready(){return this.inner.ready;}
 init(){return this.inner.init();}
 connect(...args){return this.inner.connect(...args);}
 async request(remote,method,body,headers,signal){
  const input=publicRequest(remote,method,body,headers);
  if(input){
   let response;
   try{
    response=await this.send(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+this.ticket},body:JSON.stringify(input),signal});
   }catch(error){if(signal?.aborted)throw error;}
   if(response){
    if(response.ok){
     const meta=JSON.parse(decodeURIComponent(response.headers.get('X-Chroma-HTTP-Meta')||''));
     return {...meta,body:response.body||new Uint8Array().buffer};
    }
    // A denied destination or expired ticket must not silently fall back.
    const status=response.status;
    const reason=response.headers.get('X-Chroma-HTTP-Error');
    await response.body?.cancel();
    if(status===401)throw Error('Browser HTTP session expired. Reconnect in Chroma.');
    if(status===403||status===429){
     const known=['invalid-origin','invalid-host','alias-loop','invalid-alias','ambiguous-alias','unexpected-record','non-public-address','no-address','alias-limit','destination-denied'];
     // Show only the hostname locally; never log a URL, path or query.
     const host=new URL(remote).hostname;
     throw Error('Public HTTP request denied for '+host+(known.includes(reason)?' ('+reason+')':'')+'.');
    }
    if(status===502)throw Error('Cloudflare HTTPS failed ('+(['dns','upstream','response','unsupported-encoding','cookie-metadata','header-metadata'].includes(reason)?reason:'unknown')+').');
    if(![503,413].includes(status))throw Error('Invalid public HTTP request');
   }
  }
  return this.inner.request(remote,method,body,headers,signal);
 }
}
