import {allowedAddress,BACKEND_BROWSER_ORIGIN} from '../browser-policy.js';

const accepted=new Set(['accept','accept-language','range','if-none-match','if-modified-since','if-range','user-agent','cookie','content-type']);
const browserHeaders=new Set(['host','connection','accept-encoding','content-length','origin','referer','dnt','upgrade-insecure-requests','priority','cache-control','pragma','sec-fetch-site','sec-fetch-mode','sec-fetch-dest','sec-fetch-user','sec-fetch-storage-access','sec-ch-ua','sec-ch-ua-mobile','sec-ch-ua-platform']);
const nativeFetch=globalThis.fetch.bind(globalThis);

const MAX_BODY=256*1024;
export function publicRequest(remote,method,body,headers){
 if(!['GET','HEAD','POST'].includes(method)||(!['POST'].includes(method)&&body!=null)||!allowedAddress(String(remote))||new URL(remote).protocol!=='https:')return null;
 const forwarded=[];
 for(const [name,value] of headers||[]){
  const key=name.toLowerCase();
  if(accepted.has(key))forwarded.push([key,value]);
  else if(value&&!browserHeaders.has(key))return null; // authorization and custom headers stay on Wisp
 }
 if(method==='POST'&&!forwarded.some(([key,value])=>key==='content-type'&&/^(?:application\/x-www-form-urlencoded|application\/json|text\/plain)(?:\s*;|$)/i.test(value)))return null;
 return {url:String(remote),method,headers:forwarded};
}

// Implements ProxyTransport, using native HTTPS for ordinary navigation,
// site cookies and small forms; Wisp remains for other protocols and methods.
async function encodeBody(body){
 let bytes;
 if(body==null)bytes=new Uint8Array();
 else if(typeof body==='string')bytes=new TextEncoder().encode(body);
 else if(body instanceof ArrayBuffer)bytes=new Uint8Array(body);
 else if(ArrayBuffer.isView(body))bytes=new Uint8Array(body.buffer,body.byteOffset,body.byteLength);
 else if(body instanceof Blob){if(body.size>MAX_BODY)throw Error('Form body too large');bytes=new Uint8Array(await body.arrayBuffer());}
 else if(body instanceof ReadableStream){
  const reader=body.getReader(),chunks=[];let size=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw Error('Form body too large');}chunks.push(value);}}finally{reader.releaseLock();}
  bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 }else throw Error('Unsupported form body');
 if(bytes.byteLength>MAX_BODY)throw Error('Form body too large');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
export class NativeHttpTransport{
 constructor(inner,ticket,{send=nativeFetch}={}){this.inner=inner;this.ticket=ticket;this.send=send;}
 get ready(){return this.inner.ready;}
 init(){return this.inner.init();}
 connect(...args){return this.inner.connect(...args);}
 async request(remote,method,body,headers,signal){
  const input=publicRequest(remote,method,body,headers);
  if(input){
   if(method==='POST')input.body=await encodeBody(body);
   let response;
   try{
    response=await this.send(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+this.ticket},body:JSON.stringify(input),signal});
   }catch(error){if(signal?.aborted||method==='POST')throw error;}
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
    if(method==='POST')throw Error('Form request failed ('+status+'); submit again only if needed.');
    if(![503,413].includes(status))throw Error('Invalid public HTTP request');
   }
  }
  return this.inner.request(remote,method,body,headers,signal);
 }
}
