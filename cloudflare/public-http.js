import {isIP} from 'node:net';
import {promises as dns} from 'node:dns';
import {allowedAddress,allowedHost,BACKEND_BROWSER_ORIGIN,isSupabaseRest,restRequestHeader,isSupportedRealtime} from '../public/browser-policy.js';

const MAX_RESPONSE=8*1024*1024;
const MAX_SCRIPT_RESPONSE=24*1024*1024;
const MAX_MEDIA_RESPONSE=32*1024*1024;
// Keep the encoded metadata bounded, with headroom below the Workers
// 128 KiB total response-header limit. Preserve upstream header semantics.
const MAX_METADATA=32*1024;
const MAX_BODY=256*1024;
const MAX_INPUT=Math.ceil(MAX_BODY/3)*4+32*1024;
const inputHeaders=new Set(['accept','accept-language','range','if-none-match','if-modified-since','if-range','user-agent','cookie','content-type']);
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
// Workers supplies its own DNS-over-HTTPS implementation through node:dns.
// A missing record family is normal; resolver errors and private answers are not.
export async function publicDns(host,resolver=dns,signal,onDenied=()=>{}){
 const reject=reason=>{onDenied(reason);return false;};
 if(!allowedHost(host))return reject('invalid-host');
 const resolve=async(method,name)=>{
  try{return await resolver[method](name);}
  catch(error){
   // Workerd's validateAnswer also reports ENOTFOUND when just the
   // requested record type is absent. Positive public address evidence
   // is still mandatory, including at the final canonical hostname.
   if(['ENODATA','ENOTFOUND'].includes(error?.code))return [];
   throw error;
  }
 };
 async function check(){
  // Validate both address families at every alias, not just the input name.
  let name=host;
  const seen=new Set();
  for(let i=0;i<8;i++){
   if(seen.has(name))return reject('alias-loop');
   if(!allowedHost(name))return reject('invalid-alias');
   seen.add(name);
   const [v4,v6,aliases]=await Promise.all([resolve('resolve4',name),resolve('resolve6',name),resolve('resolveCname',name)]);
   const normalize=value=>typeof value==='string'?value.toLowerCase().replace(/\.$/,''):'';
   if(aliases.length>1)return reject('ambiguous-alias');
   const alias=aliases.length?normalize(aliases[0]):null;
   if(aliases.length&&!allowedHost(alias))return reject('invalid-alias');
   const records=[...v4,...v6];
   const addresses=records.filter(value=>typeof value==='string'&&isIP(value));
   // Some Workerd releases expose a CNAME in address results. Accept only
   // the exact alias independently returned by resolveCname, never an
   // unverified name or a private address. Validate the terminal host too.
   if(records.some(value=>!(typeof value==='string'&&isIP(value))&&(!alias||normalize(value)!==alias)))return reject('unexpected-record');
   if(addresses.some(value=>!publicIp(value)))return reject('non-public-address');
   if(!alias)return addresses.length>0||reject('no-address');
   name=alias;
  }
  return reject('alias-limit');
 }
 if(!signal)return check();
 signal.throwIfAborted();
 let onAbort;
 try{return await Promise.race([check(),new Promise((_,reject)=>{
  onAbort=()=>reject(Error('DNS deadline exceeded'));
  signal.addEventListener('abort',onAbort,{once:true});
 })]);}finally{if(onAbort)signal.removeEventListener('abort',onAbort);}
}

// Content-addressed public game resources are immutable by design. Restrict
// the fast path to the game's published data directory and anonymous GETs.
// Other websites, private sessions, range requests and forms keep the
// existing uncached transport and limits.
export function publicGameAsset(url,method,headers){
 return method==='GET'&&url.origin==='https://taisei-project.github.io'&&
  /^\/taisei-web-test\/data\/[a-f0-9]{64}$/.test(url.pathname)&&!url.search&&
  !['cookie','authorization','apikey','range','if-range','if-none-match','if-modified-since'].some(name=>headers.has(name));
}
const SMALL_GAME_CACHE=2*1024*1024;
const gameCacheKey=url=>BACKEND_BROWSER_ORIGIN+'/api/asset-cache/v3/taisei/'+url.pathname.split('/').pop();
async function gameHash(bytes){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function publicHttpRequest(req,{authorize,send=fetch,resolver=dns,cache=null,waitUntil=null}){
 if(req.method!=='POST'||req.headers.get('origin')!==BACKEND_BROWSER_ORIGIN)return deny(403,'Invalid HTTP request','invalid-origin');
 const ticket=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization')||'')?.[1];
 if(!ticket)return deny(401,'Browser session required');
 let input;
 try{input=JSON.parse(new TextDecoder().decode(await readBounded(req.body,MAX_INPUT)));}catch{return deny(400,'Invalid HTTP request','invalid-envelope');}
 if(!input||typeof input.url!=='string'||!['GET','HEAD','POST'].includes(input.method)||!Array.isArray(input.headers))return deny(400,'Unsupported HTTP request','unsupported-request');
 if(input.url.length>4000)return deny(400,'Destination URL exceeds limit','url-limit');
 if(!allowedAddress(input.url))return deny(400,'Unsupported destination','unsupported-destination');
 if(input.headers.length>16)return deny(400,'Too many request headers','header-count-limit');
 const url=new URL(input.url);
 if(url.protocol!=='https:')return deny(400,'Public HTTPS only','https-required');
 url.hash='';
 let requestBody;
 if(input.method==='POST'){
  if(typeof input.body!=='string'||input.body.length>Math.ceil(MAX_BODY/3)*4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.body))return deny(400,'Invalid request body','invalid-body');
  try{requestBody=Uint8Array.from(atob(input.body),ch=>ch.charCodeAt(0));}catch{return deny(400,'Invalid request body','invalid-body');}
  if(requestBody.byteLength>MAX_BODY)return deny(413,'Request body too large');
 }else if(input.body!=null)return deny(400,'Unexpected request body','unexpected-body');
 const headers=new Headers();
 try{
  for(const pair of input.headers){
   if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||typeof pair[1]!=='string'||!(inputHeaders.has(pair[0].toLowerCase())||restRequestHeader(url,pair[0])))return deny(400,'Unsupported header','unsupported-header');
   if(pair[1].length>(['cookie','authorization','apikey'].includes(pair[0].toLowerCase())?8192:2048))return deny(400,'Header exceeds limit','header-size-limit');
   // Never send the outer browser ticket to a destination in an inner header.
   if(pair[1].includes(ticket))return deny(400,'Invalid destination header','invalid-destination-header');
   headers.append(pair[0],pair[1]);
  }
 }catch{return deny(400,'Invalid header','invalid-header');}
 if(input.method==='POST'&&!/^(?:application\/x-www-form-urlencoded|application\/json|text\/plain)(?:\s*;|$)/i.test(headers.get('content-type')||''))return deny(400,'Unsupported form content type','unsupported-content-type');
 const gameAsset=publicGameAsset(url,input.method,headers);
 if(!await authorize(ticket,gameAsset))return deny(401,'Browser session expired or HTTP allowance exhausted');
 // HEAD describes a resource without transferring it. The byte ceiling is
 // applied to actual bodies, not to the advertised size of a media file.
 const rangeRequest=input.method==='GET'&&headers.has('range');
 // Large bundles often use extensionless /js/ paths. Give these transfers
 // enough time without raising the deadline for unrelated requests.
 const scriptHint=input.method==='GET'&&(/(?:\/js\/|\.m?js$)/i.test(url.pathname)||/\b(?:javascript|ecmascript)\b/i.test(headers.get('accept')||''));
 const signal=AbortSignal.timeout(gameAsset||rangeRequest||scriptHint?60000:15000);
 let stage='dns';
 try{
  let denial='destination-denied';
  if(!await publicDns(url.hostname,resolver,signal,reason=>{denial=reason;})){
   console.info('Native HTTP denied',{reason:denial});
   return deny(403,'Destination could not be verified as public',denial);
  }
  const cacheKey=gameAsset&&cache?gameCacheKey(url):null;
  if(cacheKey){
   try{
    const hit=await cache.match(cacheKey);
    if(hit){
     const h=new Headers(hit.headers);
     h.set('Cache-Control','no-store');h.set('X-Chroma-Asset-Cache','hit');
     return new Response(hit.body,{status:200,headers:h});
    }
   }catch{} // Cache availability must not break a normal authenticated download.
  }
  stage='upstream';
  // Hashes identify decoded files, not compressed HTTP representations.
  // Ask the origin for identity bytes on these anonymous binary requests.
  if(gameAsset||rangeRequest||scriptHint)headers.set('Accept-Encoding','identity');
  // Scramjet supplies destination-scoped site cookies, never the outer
  // Chroma cookie or bearer ticket. Redirects are returned to the browser
  // engine so that credentials are not forwarded automatically across hosts.
  const response=await send(url,{method:input.method,headers,body:requestBody,redirect:'manual',cache:'no-store',signal});
  // Workers decodes supported origin compression when the body is read.
  // The envelope carries decoded bytes and omits origin encoding/length.
  stage='response';
  // Do not relay redirects for credential-bearing REST calls; a new request
  // must be constructed by the application for the intended destination.
  if(isSupabaseRest(url)&&(headers.has('authorization')||headers.has('apikey'))&&[301,302,303,307,308].includes(response.status)){await response.body?.cancel();return deny(502,'Credentialed REST redirect refused','api-redirect');}
  const encoding=response.headers.get('content-encoding')?.toLowerCase();
  if(encoding&&!['identity','gzip','br','deflate'].includes(encoding)){await response.body?.cancel();return failed('unsupported-encoding');}
  // Byte offsets refer to the original representation. A decoded compressed
  // partial response cannot be safely handed to a media player's range loader.
  if(response.status===206&&encoding&&encoding!=='identity'){await response.body?.cancel();return failed('range-encoding');}
  const contentType=response.headers.get('content-type')||'';
  const mediaRange=rangeRequest&&response.status===206&&/^(?:audio|video)\//i.test(contentType);
  const script=input.method==='GET'&&response.status===200&&/^(?:application|text)\/(?:javascript|ecmascript|x-javascript)(?:\s*;|$)/i.test(contentType);
  const responseLimit=gameAsset||mediaRange?MAX_MEDIA_RESPONSE:script?MAX_SCRIPT_RESPONSE:MAX_RESPONSE;
  const declaredLength=response.headers.get('content-length');
  const identityLength=(!encoding||encoding==='identity')&&declaredLength!==null&&/^\d+$/.test(declaredLength)&&Number.isSafeInteger(Number(declaredLength));
  if(response.body&&Number(declaredLength)>responseLimit){await response.body.cancel();return deny(413,'Origin response exceeds HTTP allowance',script?'script-size-limit':undefined);}
  const raw=[...response.headers].filter(([key])=>!hopHeaders.has(key.toLowerCase())&&key.toLowerCase()!=='set-cookie');
  // Preserve the original length only when it describes the bytes actually
  // delivered (or the representation described by a bodyless HEAD/304).
  if(identityLength&&(response.body||input.method==='HEAD'||response.status===304))raw.push(['content-length',declaredLength]);
  if(response.headers.has('set-cookie')){
   const cookies=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():typeof response.headers.getAll==='function'?response.headers.getAll('Set-Cookie'):[];
   if(!cookies.length){await response.body?.cancel();return failed('cookie-metadata');}
   for(const value of cookies)raw.push(['set-cookie',value]);
  }
  const meta=encodeURIComponent(JSON.stringify({status:response.status,statusText:response.statusText,headers:raw}));
  if(meta.length>MAX_METADATA){await response.body?.cancel();return failed('header-metadata');}
  const envelopeHeaders={'X-Chroma-HTTP-Meta':meta,'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
  const length=response.headers.get('content-length');
  // Buffer small, known-length scripts only. Large scripts stream through
  // the Worker and are assembled and checked once in the browser controller.
  if(script&&response.body&&identityLength&&Number(declaredLength)<=2*1024*1024){
   let bytes;
   try{bytes=await readBounded(response.body,2*1024*1024);}catch{return failed('script-read');}
   if(bytes.byteLength!==Number(declaredLength))return failed('script-length');
   return new Response(bytes,{headers:{...envelopeHeaders,'Content-Length':String(bytes.byteLength)}});
  }
  // Cache only complete, verified, anonymous, small identity-encoded files.
  // Large or compressed transfers remain bounded streams to protect memory.
  if(gameAsset&&response.status===200&&response.body&&
    (!encoding||encoding==='identity')&&length!==null&&/^\d+$/.test(length)&&Number(length)<=SMALL_GAME_CACHE){
   const bytes=await readBounded(response.body,SMALL_GAME_CACHE);
   if(bytes.byteLength!==Number(length)||await gameHash(bytes)!==url.pathname.split('/').pop()){console.info('Public game asset mismatch',{expectedBytes:Number(length),receivedBytes:bytes.byteLength,encoding:encoding||'identity'});return failed('asset-integrity');}
   const h=new Headers(envelopeHeaders);
   h.set('Content-Length',String(bytes.byteLength));h.set('X-Chroma-Asset-Cache','miss');
   if(cacheKey&&!response.headers.has('set-cookie')&&!/\b(?:private|no-store)\b/i.test(response.headers.get('cache-control')||'')&&(!response.headers.has('vary')||response.headers.get('vary').trim().toLowerCase()==='accept-encoding')){
    const cachedHeaders=new Headers(h);cachedHeaders.set('Cache-Control','public, max-age=604800');
    const write=cache.put(cacheKey,new Response(bytes,{headers:cachedHeaders})).catch(()=>{});
    if(waitUntil)waitUntil(write);else await write;
   }
   return new Response(bytes,{headers:h});
  }
  let size=0;
  // A decoded stream cannot use the compressed origin length. For an
  // identity-encoded body, detect short/overlong transfers rather than
  // silently returning a successful, incomplete binary file.
  const declared=response.headers.get('content-length');
  const expected=response.body&&(!encoding||encoding==='identity')&&declared!==null&&/^\d+$/.test(declared)?Number(declared):null;
  // Use Workers' native fixed-length binary stream when the origin has
  // supplied a trustworthy identity length. No JS chunk reassembly.
  if((gameAsset||mediaRange||script)&&expected!==null&&typeof FixedLengthStream==='function'){
   const stream=new FixedLengthStream(expected);
   const transfer=response.body.pipeTo(stream.writable);
   // Returning the readable end lets backpressure flow to the origin.
   if(waitUntil)waitUntil(transfer.catch(()=>{}));else transfer.catch(()=>{});
   return new Response(stream.readable,{headers:envelopeHeaders});
  }
  const responseBody=response.body?.pipeThrough(new TransformStream({transform(chunk,controller){
   size+=chunk.byteLength;
   if(size>responseLimit||expected!==null&&size>expected){if(script)console.info('Script transfer rejected',{reason:size>responseLimit?'script-size-limit':'script-length',receivedBytes:size});controller.error(Error('Origin response exceeds expected length'));return;}
   controller.enqueue(chunk);
  },flush(controller){if(expected!==null&&size!==expected)controller.error(Error('Incomplete origin response'));}}))||null;
  return new Response(responseBody,{headers:envelopeHeaders});
 }catch{return failed(stage);}
}

// Fixed public target only; no caller-selected URL, ticket or private data.
export async function probePublicHttp(send=fetch,resolver=dns){
 const signal=AbortSignal.timeout(8000);
 let dns=false,https=false,status=null,dnsReason=null;
 try{dns=await publicDns('example.com',resolver,signal,reason=>{dnsReason=reason;});}catch(error){dnsReason=['ENODATA','ENOTFOUND','ETIMEOUT','ESERVFAIL','EREFUSED','EAI_AGAIN'].includes(error?.code)?error.code:'resolver-error';}
 try{const r=await send('https://example.com/',{redirect:'manual',signal});status=r.status;await readBounded(r.body,65536);https=r.ok;}catch{}
 const publicChecks=await Promise.all(['www.google.com','www.gstatic.com'].map(async host=>{
  let reason=null;
  try{const ok=await publicDns(host,resolver,AbortSignal.timeout(5000),value=>{reason=value;});return {host,dns:ok,reason};}
  catch{return {host,dns:false,reason:'resolver-error'};}
 }));
 return {dns,https,status,dnsReason,resolver:'workers-node-dns',publicChecks};
}

/** Use the platform's supported HTTPS upgrade for the known realtime API.
 * The outer upgrade is authenticated; the destination is sent in the initial
 * frame rather than the request URL so site keys are not in invocation URLs.
 */
export async function realtimeUpgrade(req,{authorize,send=fetch,resolver=dns,pair=()=>new WebSocketPair(),upgrade=socket=>new Response(null,{status:101,webSocket:socket})}){
 const url=new URL(req.url);
 const ticket=/^\/api\/realtime\/([A-Za-z0-9_-]{43})\/$/.exec(url.pathname)?.[1];
 if(req.method!=='GET'||req.headers.get('origin')!==BACKEND_BROWSER_ORIGIN||req.headers.get('upgrade')?.toLowerCase()!=='websocket')return deny(403,'Invalid realtime connection');
 if(!ticket||!await authorize(ticket))return deny(401,'Browser session required');
 const [client,local]=Object.values(pair());
 local.accept();
 let upstream,phase='opening',bytes=0;
 const maxBytes=8*1024*1024,maxFrame=256*1024;
 const close=(code=1000,reason='')=>{
  if(phase==='closed')return;
  phase='closed';clearTimeout(timer);clearTimeout(expiry);
  for(const socket of [local,upstream])try{socket?.close(code,reason);}catch{}
 };
 const fail=()=>{try{local.send(JSON.stringify({ok:false}));}catch{}close(1011,'Realtime connection failed');};
 const timer=setTimeout(fail,12000),expiry=setTimeout(()=>close(1000,'Session expired'),10*60*1000);
 const forward=(socket,data)=>{
  const size=typeof data==='string'?new TextEncoder().encode(data).length:data?.byteLength;
  if(!Number.isSafeInteger(size)||size>maxFrame||(bytes+=size)>maxBytes){close(1009,'Realtime allowance exceeded');return;}
  try{socket.send(data);}catch{close(1011,'Realtime send failed');}
 };
 local.addEventListener('close',()=>close());
 local.addEventListener('error',()=>close(1011,'Realtime connection failed'));
 local.addEventListener('message',async event=>{
  if(phase==='ready'){forward(upstream,event.data);return;}
  if(phase!=='opening'||typeof event.data!=='string'||event.data.length>8192){fail();return;}
  phase='connecting';
  try{
   const input=JSON.parse(event.data);
   if(!isSupportedRealtime(input?.url)||!Array.isArray(input.protocols)||input.protocols.length>4||input.protocols.some(p=>typeof p!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(p))||input.url.includes(ticket)){fail();return;}
   const target=new URL(input.url);
   target.protocol='https:';
   const signal=AbortSignal.timeout(10000);
   if(!await publicDns(target.hostname,resolver,signal)){fail();return;}
   if(phase==='closed')return;
   const headers=new Headers({Upgrade:'websocket'});
   if(input.protocols.length)headers.set('Sec-WebSocket-Protocol',input.protocols.join(', '));
   // Do not forward cookies, browser tickets, arbitrary headers or forged Origin.
   const response=await send(target,{headers,redirect:'manual',signal});
   if(response.status!==101||!response.webSocket){await response.body?.cancel();fail();return;}
   const socket=response.webSocket;
   if(phase==='closed'){try{socket.accept();socket.close();}catch{}return;}
   upstream=socket;
   const protocol=response.headers.get('Sec-WebSocket-Protocol')||'';
   if(protocol&&!input.protocols.includes(protocol)){socket.accept();fail();return;}
   socket.addEventListener('message',message=>{if(phase==='ready')forward(local,message.data);});
   socket.addEventListener('close',event=>close(event.code===1000?1000:1011,'Realtime closed'));
   socket.addEventListener('error',()=>close(1011,'Realtime connection failed'));
   socket.binaryType='arraybuffer';local.binaryType='arraybuffer';
   socket.accept();
   clearTimeout(timer);phase='ready';
   local.send(JSON.stringify({ok:true,protocol}));
  }catch{fail();}
 });
 return upgrade(client);
}
