import {isIP} from 'node:net';
import {allowedAddress,allowedHost,BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';

const MAX_RESPONSE=8*1024*1024;
const MAX_INPUT=12*1024;
const inputHeaders=new Set(['accept','accept-language','range','if-none-match','if-modified-since','if-range','user-agent']);
const hopHeaders=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','transfer-encoding','upgrade','te','trailer','content-length','content-encoding']);
const deny=(status,message,reason)=>new Response(message,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff',...(reason?{'X-Chroma-HTTP-Error':reason}:{})}});
const failed=reason=>{console.info('Native HTTP failed',{reason});return deny(502,'Public HTTPS request failed',reason);};

export function publicIp(value){
 const version=isIP(value);
 if(version===4){
  const [a,b,c]=value.split('.').map(Number);
  return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||b===0||b===88&&c===99))&&!(a===198&&(b===18||b===19||b===51&&c===100))&&!(a===203&&b===0&&c===113);
 }
 if(version!==6)return false;
 const [first,second]=new URL('https://['+value+']/').hostname.slice(1,-1).split(':').map(x=>parseInt(x,16)||0);
 return first>=0x2000&&first<0x4000&&first!==0x2002&&first!==0x3fff&&!(first===0x2001&&(second<0x200||second===0xdb8));
}
async function readBounded(body,limit){
 if(!body)return new Uint8Array();
 const reader=body.getReader(),chunks=[];let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>limit){await reader.cancel();throw Error('Body limit exceeded');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return bytes;
}
export async function publicDns(host,send,signal){
 // No VPC bindings or private resolver. Reject private/reserved answers and
 // aliases before the normal public Cloudflare fetch; no DNS overrides.
 const answers=await Promise.all([1,28].map(async type=>{
  const url=new URL('https://cloudflare-dns.com/dns-query');
  url.searchParams.set('name',host);url.searchParams.set('type',String(type));
  const res=await send(url,{headers:{Accept:'application/dns-json'},redirect:'error',signal});
  if(!res.ok)throw Error('DNS unavailable');
  const data=JSON.parse(new TextDecoder().decode(await readBounded(res.body,32768)));
  if(data.Status!==0)throw Error('DNS unavailable');
  return data.Answer||[];
 }));
 const records=answers.flat();
 const addresses=records.filter(x=>x.type===1||x.type===28);
 return addresses.length>0&&addresses.every(x=>publicIp(x.data))&&records.filter(x=>x.type===5).every(x=>allowedHost(x.data));
}

export async function publicHttpRequest(req,{authorize,send=fetch}){
 if(req.method!=='POST'||req.headers.get('origin')!==BACKEND_BROWSER_ORIGIN)return deny(403,'Invalid HTTP request');
 const ticket=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization')||'')?.[1];
 if(!ticket)return deny(401,'Browser session required');
 let input;
 try{input=JSON.parse(new TextDecoder().decode(await readBounded(req.body,MAX_INPUT)));}catch{return deny(400,'Invalid HTTP request');}
 if(!input||typeof input.url!=='string'||input.url.length>4000||!allowedAddress(input.url)||!['GET','HEAD'].includes(input.method)||!Array.isArray(input.headers)||input.headers.length>16)return deny(400,'Unsupported HTTP request');
 const url=new URL(input.url);
 if(url.protocol!=='https:')return deny(400,'Public HTTPS only');
 url.hash='';
 const headers=new Headers();
 try{
  for(const pair of input.headers){
   if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||typeof pair[1]!=='string'||!inputHeaders.has(pair[0].toLowerCase())||pair[1].length>2048)return deny(400,'Unsupported header');
   headers.append(pair[0],pair[1]);
  }
 }catch{return deny(400,'Invalid header');}
 if(!await authorize(ticket))return deny(401,'Browser session expired or HTTP allowance exhausted');
 const signal=AbortSignal.timeout(15000);
 let stage='dns';
 try{
  if(!await publicDns(url.hostname,send,signal))return deny(403,'Destination is not public');
  stage='upstream';
  // Never follow redirects or forward Chroma credentials. No cache is shared
  // between accounts; origin cookies stay in the transport metadata.
  const response=await send(url,{method:input.method,headers,redirect:'manual',cache:'no-store',signal});
  // Workers decodes supported origin compression when the body is read.
  // The envelope carries decoded bytes and omits origin encoding/length.
  stage='response';
  const encoding=response.headers.get('content-encoding')?.toLowerCase();
  if(encoding&&!['identity','gzip','br','deflate'].includes(encoding)){await response.body?.cancel();return failed('unsupported-encoding');}
  if(Number(response.headers.get('content-length'))>MAX_RESPONSE){await response.body?.cancel();return deny(413,'Origin response exceeds HTTP allowance');}
  const raw=[...response.headers].filter(([key])=>!hopHeaders.has(key.toLowerCase())&&key.toLowerCase()!=='set-cookie');
  if(response.headers.has('set-cookie')){
   const cookies=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():typeof response.headers.getAll==='function'?response.headers.getAll('Set-Cookie'):[];
   if(!cookies.length){await response.body?.cancel();return failed('cookie-metadata');}
   for(const value of cookies)raw.push(['set-cookie',value]);
  }
  const meta=encodeURIComponent(JSON.stringify({status:response.status,statusText:response.statusText,headers:raw}));
  if(meta.length>8192){await response.body?.cancel();return failed('header-metadata');}
  let size=0;
  const body=response.body?.pipeThrough(new TransformStream({transform(chunk,controller){
   size+=chunk.byteLength;
   if(size>MAX_RESPONSE){controller.error(Error('Origin response exceeds HTTP allowance'));return;}
   controller.enqueue(chunk);
  }}))||null;
  return new Response(body,{headers:{'X-Chroma-HTTP-Meta':meta,'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}});
 }catch{return failed(stage);}
}

// Fixed public target only; no caller-selected URL, ticket or private data.
export async function probePublicHttp(send=fetch){
 const signal=AbortSignal.timeout(8000);
 let dns=false,https=false,status=null;
 try{dns=await publicDns('example.com',send,signal);}catch{}
 try{const r=await send('https://example.com/',{redirect:'manual',signal});status=r.status;await readBounded(r.body,65536);https=r.ok;}catch{}
 return {dns,https,status};
}
