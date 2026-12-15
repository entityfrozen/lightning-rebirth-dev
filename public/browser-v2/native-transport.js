import {allowedAddress,BACKEND_BROWSER_ORIGIN,restRequestHeader,isSupportedRealtime} from '../browser-policy.js';

const accepted=new Set(['accept','accept-language','range','if-none-match','if-modified-since','if-range','user-agent','cookie','content-type']);
const browserHeaders=new Set(['host','connection','accept-encoding','content-length','origin','referer','dnt','upgrade-insecure-requests','priority','cache-control','pragma','sec-fetch-site','sec-fetch-mode','sec-fetch-dest','sec-fetch-user','sec-fetch-storage-access','sec-ch-ua','sec-ch-ua-mobile','sec-ch-ua-platform']);
const nativeFetch=globalThis.fetch.bind(globalThis);

const MAX_BODY=256*1024;
const MAX_SCRIPT_RESPONSE=24*1024*1024;

async function readScriptBytes(response){
 if(!response.body)return new ArrayBuffer(0);
 const reader=response.body.getReader(),chunks=[];
 let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>MAX_SCRIPT_RESPONSE){await reader.cancel();throw Error('Script size limit exceeded');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return bytes.buffer;
}
export function publicRequest(remote,method,body,headers,onFallback=()=>{}){
 const skip=(reason,header)=>{onFallback(reason,header);return null;};
 if(!['GET','HEAD','POST'].includes(method))return skip('unsupported-method');
 if(method!=='POST'&&body!=null)return skip('unexpected-body');
 if(!allowedAddress(String(remote)))return skip('destination-not-supported');
 if(new URL(remote).protocol!=='https:')return skip('non-https');
 const forwarded=[];
 for(const [name,value] of headers||[]){
  const key=name.toLowerCase();
  if(accepted.has(key)||restRequestHeader(remote,key))forwarded.push([key,value]);
  else if(value&&!browserHeaders.has(key))return skip('unsupported-header',key); // unrecognized application headers stay on Wisp
 }
 if(method==='POST'&&!forwarded.some(([key,value])=>key==='content-type'&&/^(?:application\/x-www-form-urlencoded|application\/json|text\/plain)(?:\s*;|$)/i.test(value)))return skip('unsupported-content-type');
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
// Taisei names its packed data files by SHA-256. A complete binary
// buffer avoids transferring many tiny stream chunks between controllers.
function gameAssetHash(input){
 const url=new URL(input.url);
 return input.method==='GET'&&url.origin==='https://taisei-project.github.io'&&!url.search&&
  !input.headers.some(([key])=>['cookie','authorization','apikey','range','if-range','if-none-match','if-modified-since'].includes(key))
  ?/^\/taisei-web-test\/data\/([a-f0-9]{64})$/.exec(url.pathname)?.[1]:null;
}
export async function verifiedGameBytes(response,hash){
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength>32*1024*1024)throw Error('Game asset exceeds transfer limit');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(digest!==hash)throw Object.assign(Error('Game asset integrity check failed'),{receivedBytes:bytes.byteLength,actualHash:digest,expectedHash:hash});
 return bytes;
}
export class NativeHttpTransport{
 constructor(inner,ticket,{send=nativeFetch,diagnostic=entry=>console.warn('[Chroma asset]',JSON.stringify(entry)),socketFactory=url=>new WebSocket(url),onSessionExpired=()=>{}}={}){this.inner=inner;this.ticket=ticket;this.send=send;this.diagnostic=diagnostic;this.socketFactory=socketFactory;this.onSessionExpired=onSessionExpired;this.sessionExpired=false;}
 get ready(){return this.inner.ready;}
 init(){return this.inner.init();}
 connect(url,protocols,requestHeaders,onopen,onmessage,onclose,onerror){
  if(isSupportedRealtime(url)&&!(requestHeaders||[]).some(([name,value])=>value&&['authorization','cookie','proxy-authorization'].includes(name.toLowerCase())))return this.connectRealtime(url,protocols,onopen,onmessage,onclose,onerror);
  let host='unknown';
  try{host=new URL(url).hostname;}catch{}
  let reported=false,opened=false;
  const note=reason=>{
   if(reported)return;
   reported=true;
   // Do not expose query strings, API keys, tokens or raw exception text.
   try{this.diagnostic({host,type:'websocket',route:'wisp',reason});}catch{}
  };
  const fail=error=>{note(opened?'socket-error':'handshake-failed');onerror(error);};
  try{
   return this.inner.connect(url,protocols,requestHeaders,(...args)=>{opened=true;onopen(...args);},onmessage,(...args)=>{
    if(!opened)note('closed-before-handshake');
    onclose(...args);
   },fail);
  }catch(error){note('handshake-failed');throw error;}
 }
 connectRealtime(url,protocols,onopen,onmessage,onclose,onerror){
  let socket,ready=false,failed=false,closed=false;
  const fail=()=>{
   if(failed||closed)return;
   failed=true;
   try{this.diagnostic({host:new URL(url).hostname,type:'websocket',route:'native',reason:'handshake-failed'});}catch{}
   if(!ready)onerror('Native realtime handshake failed');
  };
  try{
   socket=this.socketFactory(BACKEND_BROWSER_ORIGIN.replace('https:','wss:')+'/api/realtime/'+this.ticket+'/');
   socket.binaryType='arraybuffer';
   socket.addEventListener('open',()=>socket.send(JSON.stringify({url:String(url),protocols:protocols||[]})));
   socket.addEventListener('message',event=>{
    if(ready){onmessage(event.data);return;}
    try{
     const response=JSON.parse(event.data);
     if(response.ok!==true){fail();socket.close();return;}
     ready=true;onopen(response.protocol||'','');
    }catch{fail();socket.close();}
   });
   socket.addEventListener('error',fail);
   socket.addEventListener('close',event=>{if(!ready)fail();closed=true;if(ready)onclose(event.code,event.reason);});
  }catch{fail();}
  return [data=>{if(ready&&socket?.readyState===1)socket.send(data);},(code,reason)=>{if(socket){try{socket.close(code,reason);}catch{socket.close();}}}];
 }
 async request(remote,method,body,headers,signal){
  if(this.sessionExpired)throw Error('Browser HTTP session expired or allowance exhausted. Reconnect in Chroma.');
  const dest=(headers||[]).find(([name])=>name.toLowerCase()==='sec-fetch-dest')?.[1];
  const type=['image','font','style','script','audio','video','document','iframe','empty','manifest','worker'].includes(dest)?dest:'other';
  const host=new URL(remote).hostname;
  let fallback='native-unavailable',unsupportedHeader;
  const note=(route,reason,status)=>{
   // Local console only. No URL paths, query strings, header values, bodies,
   // cookies, tickets or raw error messages are included.
   try{this.diagnostic({host,type,route,reason,...(unsupportedHeader?{header:unsupportedHeader}:{}),...(Number.isInteger(status)?{status}:{})});}catch{}
  };
  const input=publicRequest(remote,method,body,headers,(reason,header)=>{fallback=reason;unsupportedHeader=header&&/^[a-z0-9-]{1,64}$/.test(header)?header:undefined;});
  if(input){
   const credentialedApi=input.headers.some(([key])=>['apikey','authorization'].includes(key));
   if(method==='POST')input.body=await encodeBody(body);
   let response;
   try{
    response=await this.send(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+this.ticket},body:JSON.stringify(input),signal});
   }catch(error){fallback='native-fetch-failed';if(signal?.aborted||method==='POST'||credentialedApi)throw error;}
   if(response){
    if(response.ok){
     const meta=JSON.parse(decodeURIComponent(response.headers.get('X-Chroma-HTTP-Meta')||''));
     if(meta.status>=400)note('native','origin-http-status',meta.status);
     const hash=gameAssetHash(input);
     if(hash&&meta.status===200){
      let bytes;
      try{bytes=await verifiedGameBytes(response,hash);}
      catch(error){note('native','game-asset-integrity');if(error.expectedHash===hash)try{this.diagnostic({host,type:'public-game-asset',route:'native',reason:'digest-mismatch',expectedHash:hash,actualHash:error.actualHash,receivedBytes:error.receivedBytes});}catch{}throw error;}
      const headers=meta.headers.filter(([name])=>!['content-length','content-encoding'].includes(name.toLowerCase()));
      headers.push(['content-length',String(bytes.byteLength)]);
      return {...meta,headers,body:bytes};
     }
     const script=method==='GET'&&meta.status===200&&meta.headers.some(([name,value])=>name.toLowerCase()==='content-type'&&/^(?:application|text)\/(?:javascript|ecmascript|x-javascript)(?:\s*;|$)/i.test(value));
     if(script){
      // Avoid partial stream reconstruction between the controller and rewriter.
      let bytes;
      try{bytes=await readScriptBytes(response);}catch(error){note('native',error.message==='Script size limit exceeded'?'script-size-limit':'script-read');throw Error('JavaScript download failed for '+host+'.');}
      const length=meta.headers.find(([name])=>name.toLowerCase()==='content-length')?.[1];
      if(length!==undefined&&Number(length)!==bytes.byteLength){note('native','script-length');throw Error('Incomplete JavaScript response for '+host+'.');}
      return {...meta,body:bytes};
     }
     return {...meta,body:response.body||new Uint8Array().buffer};
    }
    // A denied destination or expired ticket must not silently fall back.
    const status=response.status;
    const reason=response.headers.get('X-Chroma-HTTP-Error');
    await response.body?.cancel();
    const badRequestReasons=['invalid-envelope','unsupported-request','url-limit','unsupported-destination','header-count-limit','https-required','invalid-body','unexpected-body','unsupported-header','header-size-limit','invalid-destination-header','invalid-header','unsupported-content-type'];
    const badRequestReason=badRequestReasons.includes(reason)?reason:'unknown';
    note('native',status===400?'request-rejected-'+badRequestReason:'transport-http-status',status);
    fallback='native-http-'+status;
    if(status===401){
     if(!this.sessionExpired){this.sessionExpired=true;try{this.onSessionExpired();}catch{}}
     throw Error('Browser HTTP session expired or allowance exhausted. Reconnect in Chroma.');
    }
    if(status===403||status===429){
     const known=['invalid-origin','invalid-host','alias-loop','invalid-alias','ambiguous-alias','unexpected-record','non-public-address','no-address','alias-limit','destination-denied'];
     // Show only the hostname locally; never log a URL, path or query.
     const host=new URL(remote).hostname;
     throw Error('Public HTTP request denied for '+host+(known.includes(reason)?' ('+reason+')':'')+'.');
    }
    if(status===400)throw Error('Invalid public HTTP request for '+host+' ('+badRequestReason+').');
    if(status===502)throw Error('Cloudflare HTTPS failed ('+(['dns','upstream','response','unsupported-encoding','range-encoding','cookie-metadata','header-metadata','api-redirect','asset-integrity','script-length','script-read'].includes(reason)?reason:'unknown')+').');
    if(status===413&&reason==='script-size-limit')throw Error('JavaScript response exceeds the 24 MiB allowance for '+host+'.');
    if(method==='POST')throw Error('Form request failed ('+status+'); submit again only if needed.');
    if(credentialedApi)throw Error('API request failed ('+status+').');
    if(![503,413].includes(status))throw Error('Invalid public HTTP request');
   }
  }
  try{return await this.inner.request(remote,method,body,headers,signal);}
  catch(error){note('wisp',fallback);throw error;}
 }
}
