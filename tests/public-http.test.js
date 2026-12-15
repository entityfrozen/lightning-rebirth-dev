import test from 'node:test';
import assert from 'node:assert/strict';
import {publicHttpRequest,publicIp,publicDns} from '../cloudflare/public-http.js';
import {publicRequest,NativeHttpTransport} from '../public/browser-v2/native-transport.js';
import {BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';

const ticket='x'.repeat(43);
const resolver={resolve4:async()=>['93.184.216.34'],resolve6:async()=>[],resolveCname:async()=>[]};
function request(url,headers=[],auth=ticket){return new Request(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',headers:{origin:BACKEND_BROWSER_ORIGIN,authorization:'Bearer '+auth,'content-type':'application/json'},body:JSON.stringify({url,method:'GET',headers})});}

test('HTTP endpoint cannot access private or reserved addresses',async()=>{
 for(const ip of ['127.0.0.1','10.1.2.3','169.254.169.254','100.64.0.1','192.168.1.1','::1','::ffff:127.0.0.1','fd00::1','fe80::1','2001:db8::1'])assert.equal(publicIp(ip),false,ip);
 assert.equal(publicIp('8.8.8.8'),true);assert.equal(publicIp('2606:4700::1111'),true);
 const send=()=>assert.fail('must not contact network');
 assert.equal((await publicHttpRequest(request('https://127.0.0.1/'),{authorize:async()=>true,send})).status,400);
 assert.equal((await publicHttpRequest(request('https://example.com/'),{authorize:async()=>false,send})).status,401);
 assert.equal((await publicHttpRequest(request('https://example.com/',[['Authorization','a=b']]),{authorize:async()=>true,send})).status,400);
 const privateResolver={...resolver,resolve4:async()=>['10.1.2.3']};
 assert.equal((await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,send,resolver:privateResolver})).status,403);
});
test('anonymous HTTPS assets preserve binary body and origin status without forwarding ticket',async()=>{
 const calls=[];
 const send=async(url,options)=>{
  calls.push({url:String(url),options});
  return new Response(new Uint8Array([137,80,78,71]),{status:206,headers:{'content-type':'image/png','content-range':'bytes 0-3/4'}});
 };
 const res=await publicHttpRequest(request('https://example.com/p.png',[['accept','image/png']]),{authorize:async x=>x===ticket,send,resolver});
 assert.equal(res.status,200);assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[137,80,78,71]);
 const meta=JSON.parse(decodeURIComponent(res.headers.get('X-Chroma-HTTP-Meta')));
 assert.equal(meta.status,206);assert.ok(meta.headers.some(([k,v])=>k==='content-type'&&v==='image/png'));
 assert.equal(calls.length,1);assert.equal(calls[0].options.redirect,'manual');assert.equal(calls[0].options.headers.get('authorization'),null);
});
test('ordinary navigation and cookies use native HTTPS; authorization and unsupported bodies remain on Wisp',async()=>{
 assert.deepEqual(publicRequest(new URL('https://example.com/'),'GET',null,[['cookie','a=b']]).headers,[['cookie','a=b']]);
 assert.equal(publicRequest(new URL('https://example.com/'),'POST','x',[]),null);
 assert.equal(publicRequest(new URL('http://example.com/'),'GET',null,[]),null);
 const inner={ready:true,request:async()=>({status:201})};
 const t=new NativeHttpTransport(inner,ticket,{send:()=>assert.fail('unexpected native request')});
 assert.equal((await t.request(new URL('https://example.com/'),'GET',null,[['authorization','x']])).status,201);
 const denied=new NativeHttpTransport({request:()=>assert.fail('must not bypass denial')},ticket,{send:async()=>new Response('denied',{status:403})});
 await assert.rejects(denied.request(new URL('https://example.com/'),'GET',null,[]),/denied/);
});

test('native fetch accepts runtime-decoded gzip responses and removes encoding metadata',async()=>{
 const send=async(url)=>{
  return new Response('decoded text',{headers:{'content-encoding':'gzip','content-type':'text/plain'}});
 };
 const res=await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,send,resolver});
 assert.equal(res.status,200);assert.equal(await res.text(),'decoded text');
 const meta=JSON.parse(decodeURIComponent(res.headers.get('X-Chroma-HTTP-Meta')));
 assert.equal(meta.headers.some(([name])=>name==='content-encoding'),false);
});
test('DNS stage failures are visible and do not silently retry with Wisp',async()=>{
 const res=await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,resolver:{...resolver,resolve4:async()=>{throw Error('DNS unavailable');}},send:()=>assert.fail('must not fetch')});
 assert.equal(res.status,502);assert.equal(res.headers.get('X-Chroma-HTTP-Error'),'dns');
 const t=new NativeHttpTransport({request:()=>assert.fail('unexpected Wisp fallback')},ticket,{send:async()=>res});
 await assert.rejects(t.request(new URL('https://example.com/'),'GET',null,[]),/Cloudflare HTTPS failed \(dns\)/);
});

test('native DNS permits absent IPv6 records but refuses private addresses and aliases',async()=>{
 const noData=async()=>{throw Object.assign(Error('No records'),{code:'ENODATA'});};
 assert.equal(await publicDns('example.com',{...resolver,resolve6:noData,resolveCname:noData}),true);
 assert.equal(await publicDns('example.com',{...resolver,resolve6:async()=>['fd00::1']}),false);
 assert.equal(await publicDns('example.com',{...resolver,resolveCname:async()=>['local.internal']}),false);
 assert.equal(await publicDns('example.com',{...resolver,resolveCname:async()=>['example.com']}),false);
 await assert.rejects(publicDns('example.com',{...resolver,resolve6:async()=>{throw Object.assign(Error('DNS failure'),{code:'ESERVFAIL'});}}),/DNS failure/);
});

test('Workerd ENOTFOUND for absent CNAME or address family is not a total DNS failure',async()=>{
 const missing=async()=>{throw Object.assign(Error('No answer of requested type'),{code:'ENOTFOUND'});};
 assert.equal(await publicDns('example.com',{...resolver,resolve6:missing,resolveCname:missing}),true);
 assert.equal(await publicDns('example.com',{resolve4:missing,resolve6:missing,resolveCname:missing}),false);
 assert.equal(await publicDns('example.com',{...resolver,resolve4:async()=>['127.0.0.1'],resolve6:missing,resolveCname:missing}),false);
 assert.equal(await publicDns('example.com',{...resolver,resolve4:async name=>name==='example.com'?['93.184.216.34']:['192.168.0.1'],resolveCname:async name=>name==='example.com'?['other.example.com']:[]}),false);
});

test('corroborated CNAME records in address answers still require a public terminal address',async()=>{
 const aliasResolver={...resolver,resolve4:async host=>host==='example.com'?['edge.example.com.','93.184.216.34']:['93.184.216.34'],resolveCname:async host=>host==='example.com'?['edge.example.com']:[]};
 assert.equal(await publicDns('example.com',aliasResolver),true);
 let denial;
 assert.equal(await publicDns('example.com',{...aliasResolver,resolve4:async()=>['edge.example.com.','10.0.0.1']},undefined,r=>denial=r),false);
 assert.equal(denial,'non-public-address');
 assert.equal(await publicDns('example.com',{...aliasResolver,resolve4:async()=>['unconfirmed.example.com.']},undefined,r=>denial=r),false);
 assert.equal(denial,'unexpected-record');
 assert.equal(await publicDns('example.com',{...aliasResolver,resolve4:async host=>host==='example.com'?['edge.example.com.']:[]},undefined,r=>denial=r),false);
 assert.equal(denial,'no-address');
});

 test('DNS denial names only the affected host and does not reveal the path or query',async()=>{
 const t=new NativeHttpTransport({request:()=>assert.fail('must not bypass denial')},ticket,{send:async()=>new Response('denied',{status:403,headers:{'X-Chroma-HTTP-Error':'no-address'}})});
 await assert.rejects(t.request(new URL('https://example.com/private?secret=example'),'GET',null,[]),error=>error.message==='Public HTTP request denied for example.com (no-address).');
});

test('small HTTPS forms preserve site cookies and never forward the Chroma ticket or follow redirects',async()=>{
 const input={url:'https://example.com/form',method:'POST',headers:[['cookie','site_session=abc'],['content-type','application/x-www-form-urlencoded']],body:btoa('q=test')};
 const req=new Request(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',headers:{origin:BACKEND_BROWSER_ORIGIN,authorization:'Bearer '+ticket},body:JSON.stringify(input)});
 const response=await publicHttpRequest(req,{authorize:async t=>t===ticket,resolver,send:async(url,options)=>{
  assert.equal(options.method,'POST');assert.equal(options.headers.get('cookie'),'site_session=abc');assert.equal(options.headers.get('authorization'),null);
  assert.equal(options.redirect,'manual');assert.equal(options.cache,'no-store');assert.equal(new TextDecoder().decode(options.body),'q=test');
  return new Response(null,{status:303,headers:{location:'https://other.example.com/'}});
 }});
 assert.equal(response.status,200);
 assert.equal(JSON.parse(decodeURIComponent(response.headers.get('X-Chroma-HTTP-Meta'))).status,303);
});
test('form submission never automatically retries via Wisp after native failure',async()=>{
 const t=new NativeHttpTransport({request:()=>assert.fail('must not duplicate submission')},ticket,{send:async(url,options)=>{
  const input=JSON.parse(options.body);assert.equal(atob(input.body),'q=test');assert.equal(input.method,'POST');return new Response('unavailable',{status:503});
 }});
 await assert.rejects(t.request(new URL('https://example.com/form'),'POST','q=test',[['content-type','application/x-www-form-urlencoded']]),/Form request failed/);
});

test('cross-site image requests carrying Scramjet storage access metadata use native HTTPS',async()=>{
 const imageHeaders=[['accept','image/avif,image/webp,image/png,*/*;q=0.8'],['sec-fetch-site','cross-site'],['sec-fetch-mode','no-cors'],['sec-fetch-dest','image'],['sec-fetch-storage-access','none'],['referer','https://example.com/']];
 const bytes=new Uint8Array([137,80,78,71,13,10,26,10]);
 const t=new NativeHttpTransport({request:()=>assert.fail('cross-site image unexpectedly fell back to Wisp')},ticket,{send:async(url,options)=>{
  const input=JSON.parse(options.body);assert.equal(input.method,'GET');assert.deepEqual(input.headers,[imageHeaders[0]]);
  return new Response(bytes,{headers:{'X-Chroma-HTTP-Meta':encodeURIComponent(JSON.stringify({status:200,statusText:'OK',headers:[['content-type','image/png']]}))}});
 }});
 const result=await t.request(new URL('https://cdn.example.com/image.png'),'GET',null,imageHeaders);
 assert.equal(result.status,200);assert.deepEqual(result.headers,[['content-type','image/png']]);
 assert.deepEqual(new Uint8Array(await new Response(result.body).arrayBuffer()),bytes);
 assert.equal(publicRequest(new URL('https://cdn.example.com/image.png'),'GET',null,[...imageHeaders,['authorization','Bearer credential']]),null);
});

test('large origin response metadata survives the native transport without losing headers or binary assets',async()=>{
 const asset=new Uint8Array([137,80,78,71,13,10,26,10]);
 const link='<https://example.com/'+ 'a'.repeat(10000)+'>; rel="preload"';
 const response=await publicHttpRequest(request('https://example.com/image.png'),{authorize:async()=>true,resolver,send:async()=>new Response(asset,{headers:{'content-type':'image/png','link':link}})});
 assert.equal(response.status,200);
 assert.ok(response.headers.get('X-Chroma-HTTP-Meta').length>8192);
 const transport=new NativeHttpTransport({request:()=>assert.fail('must preserve native response')},ticket,{send:async()=>response});
 const result=await transport.request(new URL('https://example.com/image.png'),'GET',null,[]);
 assert.equal(result.status,200);assert.ok(result.headers.some(([key,value])=>key==='link'&&value===link));
 assert.deepEqual(new Uint8Array(await new Response(result.body).arrayBuffer()),asset);
});
test('native response metadata remains bounded',async()=>{
 const response=await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,resolver,send:async()=>new Response('data',{headers:{'link':'a'.repeat(33000)}})});
 assert.equal(response.status,502);assert.equal(response.headers.get('X-Chroma-HTTP-Error'),'header-metadata');
});

test('failed asset routing diagnostics omit URL path, query and credential values',async()=>{
 const entries=[];
 const t=new NativeHttpTransport({request:async()=>{throw Error('private error text');}},ticket,{diagnostic:entry=>entries.push(entry),send:()=>assert.fail('unexpected native request')});
 await assert.rejects(t.request(new URL('https://example.com/private?key=secret'),'GET',null,[['sec-fetch-dest','image'],['authorization','Bearer secret']]),/private error/);
 assert.deepEqual(entries,[{host:'example.com',type:'image',route:'wisp',reason:'unsupported-header',header:'authorization'}]);
});
test('origin error status is visible separately from transport HTTP status',async()=>{
 const entries=[];
 const t=new NativeHttpTransport({request:()=>assert.fail('unexpected Wisp request')},ticket,{diagnostic:entry=>entries.push(entry),send:async()=>new Response('forbidden',{headers:{'X-Chroma-HTTP-Meta':encodeURIComponent(JSON.stringify({status:403,statusText:'Forbidden',headers:[]}))}})});
 const result=await t.request(new URL('https://example.com/image.png'),'GET',null,[['sec-fetch-dest','image']]);
 assert.equal(result.status,403);
 assert.deepEqual(entries,[{host:'example.com',type:'image',route:'native',reason:'origin-http-status',status:403}]);
});

test('Supabase REST schema and application credentials use native HTTPS without forwarding the browser ticket',async()=>{
 const url='https://project-example.supabase.co/rest/v1/items';
 const headers=[['Accept-Profile','public'],['apikey','test-publishable-key'],['Authorization','Bearer test-site-token'],['x-client-info','test-client']];
 const transport=new NativeHttpTransport({request:()=>assert.fail('REST request must not fall back')},ticket,{send:async(endpoint,options)=>{
  const req=new Request(endpoint,{...options,headers:{...options.headers,origin:BACKEND_BROWSER_ORIGIN}});
  return publicHttpRequest(req,{authorize:async value=>value===ticket,resolver,send:async(destination,init)=>{
   assert.equal(String(destination),url);assert.equal(init.headers.get('accept-profile'),'public');assert.equal(init.headers.get('apikey'),'test-publishable-key');assert.equal(init.headers.get('authorization'),'Bearer test-site-token');assert.equal(init.redirect,'manual');assert.equal(init.cache,'no-store');
   return new Response('[]',{headers:{'content-type':'application/json'}});
  }});
 }});
 const result=await transport.request(new URL(url),'GET',null,headers);
 assert.equal(result.status,200);assert.equal(await new Response(result.body).text(),'[]');
 for(const target of ['https://project-example.supabase.co.evil.com/rest/v1/items','https://project-example.supabase.co/other','https://example.com/rest/v1/items']){
  assert.equal(publicRequest(new URL(target),'GET',null,headers),null);
  assert.equal((await publicHttpRequest(request(target,headers),{authorize:async()=>true,send:()=>assert.fail('unapproved scope')})).status,400);
 }
});
test('credentialed REST requests still require a valid ticket and public DNS and never relay redirects',async()=>{
 const url='https://project-example.supabase.co/rest/v1/items';
 const headers=[['apikey','test-key']];
 const noFetch=()=>assert.fail('must not reach origin');
 assert.equal((await publicHttpRequest(request(url,headers),{authorize:async()=>false,send:noFetch})).status,401);
 assert.equal((await publicHttpRequest(request(url,headers),{authorize:async()=>true,resolver:{...resolver,resolve4:async()=>['127.0.0.1']},send:noFetch})).status,403);
 assert.equal((await publicHttpRequest(request(url,[['authorization','Bearer '+ticket]]),{authorize:async()=>true,send:noFetch})).status,400);
 const res=await publicHttpRequest(request(url,headers),{authorize:async()=>true,resolver,send:async()=>new Response(null,{status:302,headers:{location:'https://example.com/'}})});
 assert.equal(res.status,502);assert.equal(res.headers.get('X-Chroma-HTTP-Error'),'api-redirect');
});
test('credentialed REST request does not retry via Wisp on native fetch failure',async()=>{
 const t=new NativeHttpTransport({request:()=>assert.fail('no credentialed fallback')},ticket,{send:async()=>{throw Error('network failed');}});
 await assert.rejects(t.request(new URL('https://project-example.supabase.co/rest/v1/items'),'GET',null,[['apikey','test-key']]),/network failed/);
});

test('WebSocket diagnostics identify the remote host without logging keys or URL paths',()=>{
 const entries=[],errors=[];
 const transport=new NativeHttpTransport({connect(url,protocols,headers,open,message,close,error){
  assert.equal(String(url),'wss://project-example.supabase.co/realtime/v1/websocket?apikey=secret');
  error(new Error('private exception'));return [()=>{},()=>{}];
 }},ticket,{diagnostic:entry=>entries.push(entry)});
 transport.connect(new URL('wss://project-example.supabase.co/realtime/v1/websocket?apikey=secret'),[],[],()=>{},()=>{},()=>{},error=>errors.push(error));
 assert.equal(errors.length,1);
 assert.deepEqual(entries,[{host:'project-example.supabase.co',type:'websocket',route:'wisp',reason:'handshake-failed'}]);
});

test('native realtime destination scope excludes arbitrary WebSocket destinations',async()=>{
 const {isSupportedRealtime}=await import('../public/browser-policy.js');
 assert.equal(isSupportedRealtime('wss://nyjpzwbbwgycxmnlswze.supabase.co/realtime/v1/websocket?apikey=test'),true);
 for(const url of ['wss://nyjpzwbbwgycxmnlswze.supabase.co.evil.com/realtime/v1/websocket','wss://nyjpzwbbwgycxmnlswze.supabase.co/other','ws://nyjpzwbbwgycxmnlswze.supabase.co/realtime/v1/websocket','wss://127.0.0.1/realtime/v1/websocket'])assert.equal(isSupportedRealtime(url),false);
});
test('native realtime upgrade requires the exact origin and an active ticket',async()=>{
 const {realtimeUpgrade}=await import('../cloudflare/public-http.js');
 const url=BACKEND_BROWSER_ORIGIN+'/api/realtime/'+ticket+'/';
 const options={authorize:async()=>false,pair:()=>assert.fail('must not create socket')};
 assert.equal((await realtimeUpgrade(new Request(url,{headers:{origin:'https://example.com',upgrade:'websocket'}}),options)).status,403);
 assert.equal((await realtimeUpgrade(new Request(url,{headers:{origin:BACKEND_BROWSER_ORIGIN,upgrade:'websocket'}}),options)).status,401);
});
test('native realtime uses the supported endpoint and delivers its handshake and messages',()=>{
 const listeners=new Map(),messages=[],opened=[],received=[];
 const fake={readyState:1,addEventListener:(name,fn)=>listeners.set(name,fn),send:value=>messages.push(value),close:()=>{}};
 const t=new NativeHttpTransport({connect:()=>assert.fail('must not use Wisp')},ticket,{socketFactory:url=>{assert.equal(url,BACKEND_BROWSER_ORIGIN.replace('https:','wss:')+'/api/realtime/'+ticket+'/');return fake;}});
 const target='wss://nyjpzwbbwgycxmnlswze.supabase.co/realtime/v1/websocket?apikey=test';
 const [send]=t.connect(new URL(target),[],[],(...args)=>opened.push(args),data=>received.push(data),()=>{},()=>assert.fail('unexpected failure'));
 listeners.get('open')();assert.deepEqual(JSON.parse(messages[0]),{url:target,protocols:[]});
 listeners.get('message')({data:JSON.stringify({ok:true,protocol:''})});assert.deepEqual(opened,[['','']]);
 listeners.get('message')({data:'room event'});assert.deepEqual(received,['room event']);
 send('join room');assert.equal(messages[1],'join room');
});

test('realtime server validates public DNS and relays only the scoped upgrade',async()=>{
 const {realtimeUpgrade}=await import('../cloudflare/public-http.js');
 const mock=()=>{const events=new Map(),sent=[];return {events,sent,accept(){},addEventListener(name,fn){events.set(name,fn);},send(data){sent.push(data);},close(){}};};
 const local=mock(),upstream=mock(),client={};
 const url=BACKEND_BROWSER_ORIGIN+'/api/realtime/'+ticket+'/';
 const response=await realtimeUpgrade(new Request(url,{headers:{origin:BACKEND_BROWSER_ORIGIN,upgrade:'websocket'}}),{authorize:async value=>value===ticket,resolver,pair:()=>({client,local}),upgrade:socket=>({socket}),send:async(target,options)=>{
  assert.equal(String(target),'https://nyjpzwbbwgycxmnlswze.supabase.co/realtime/v1/websocket?apikey=test');
  assert.equal(options.headers.get('upgrade'),'websocket');assert.equal(options.headers.get('authorization'),null);assert.equal(options.headers.get('cookie'),null);assert.equal(options.redirect,'manual');
  return {status:101,webSocket:upstream,headers:new Headers()};
 }});
 assert.equal(response.socket,client);
 try{
  await local.events.get('message')({data:JSON.stringify({url:'wss://nyjpzwbbwgycxmnlswze.supabase.co/realtime/v1/websocket?apikey=test',protocols:[]})});
  assert.deepEqual(JSON.parse(local.sent[0]),{ok:true,protocol:''});
  await local.events.get('message')({data:'join'});assert.deepEqual(upstream.sent,['join']);
  upstream.events.get('message')({data:'joined'});assert.equal(local.sent[1],'joined');
 }finally{local.events.get('close')();}
});

test('PeerJS Cloud signaling uses the exact native WebSocket endpoint',async()=>{
 const {isSupportedRealtime}=await import('../public/browser-policy.js');
 const target='wss://0.peerjs.com/peerjs?key=peerjs&id=test-peer&token=test-token&version=1.5.5';
 assert.equal(isSupportedRealtime(target),true);
 for(const url of ['wss://0.peerjs.com.evil.com/peerjs','wss://0.peerjs.com/other','wss://0.peerjs.com:444/peerjs','ws://0.peerjs.com/peerjs','wss://user@0.peerjs.com/peerjs','wss://1.peerjs.com/peerjs'])assert.equal(isSupportedRealtime(url),false,url);
 const events=new Map(),sent=[],opened=[],received=[];
 const socket={readyState:1,addEventListener:(name,fn)=>events.set(name,fn),send:data=>sent.push(data),close(){}};
 const transport=new NativeHttpTransport({connect:()=>assert.fail('PeerJS must not fall back to raw TCP')},ticket,{socketFactory:()=>socket});
 const [send]=transport.connect(new URL(target),[],[],(...args)=>opened.push(args),data=>received.push(data),()=>{},()=>assert.fail('unexpected handshake failure'));
 events.get('open')();assert.deepEqual(JSON.parse(sent[0]),{url:target,protocols:[]});
 events.get('message')({data:JSON.stringify({ok:true,protocol:''})});
 events.get('message')({data:'{"type":"OPEN"}'});
 assert.deepEqual(opened,[['','']]);assert.deepEqual(received,['{"type":"OPEN"}']);
 send('{"type":"HEARTBEAT"}');assert.equal(sent[1],'{"type":"HEARTBEAT"}');
});
test('PeerJS native upgrade preserves the signaling URL without sending Chroma credentials',async()=>{
 const {realtimeUpgrade}=await import('../cloudflare/public-http.js');
 const mock=()=>{const events=new Map(),sent=[];return {events,sent,accept(){},addEventListener(name,fn){events.set(name,fn);},send(data){sent.push(data);},close(){}};};
 const local=mock(),upstream=mock(),client={};
 const target='wss://0.peerjs.com/peerjs?key=peerjs&id=test-peer&token=test-token&version=1.5.5';
 const url=BACKEND_BROWSER_ORIGIN+'/api/realtime/'+ticket+'/';
 const response=await realtimeUpgrade(new Request(url,{headers:{origin:BACKEND_BROWSER_ORIGIN,upgrade:'websocket'}}),{authorize:async value=>value===ticket,resolver,pair:()=>({client,local}),upgrade:socket=>({socket}),send:async(destination,options)=>{
  assert.equal(String(destination),target.replace('wss:','https:'));
  assert.equal(options.headers.get('upgrade'),'websocket');
  assert.equal(options.headers.get('authorization'),null);
  assert.equal(options.headers.get('cookie'),null);
  assert.equal(options.redirect,'manual');
  return {status:101,webSocket:upstream,headers:new Headers()};
 }});
 assert.equal(response.socket,client);
 try{
  await local.events.get('message')({data:JSON.stringify({url:target,protocols:[]})});
  assert.deepEqual(JSON.parse(local.sent[0]),{ok:true,protocol:''});
  upstream.events.get('message')({data:'{"type":"OPEN"}'});
  assert.equal(local.sent[1],'{"type":"OPEN"}');
 }finally{local.events.get('close')();}
});

test('public content-addressed Taisei downloads retain large-file allowance and access checks',async()=>{
 const url='https://taisei-project.github.io/taisei-web-test/data/'+'a'.repeat(64);
 let calls=0;
 const send=async(_url,init)=>{calls++;assert.equal(init.headers.get('accept-encoding'),'identity');assert.equal(init.cache,'no-store');return new Response(new Uint8Array(9*1024*1024),{headers:{'content-length':String(9*1024*1024)}});};
 const response=await publicHttpRequest(request(url),{authorize:async()=>true,send,resolver});
 assert.equal(response.status,200);assert.equal((await response.arrayBuffer()).byteLength,9*1024*1024);
 assert.equal((await publicHttpRequest(request(url),{authorize:async()=>false,send,resolver})).status,401);
 assert.equal((await publicHttpRequest(request(url),{authorize:async()=>true,send,resolver:{...resolver,resolve4:async()=>['10.1.2.3']}})).status,403);
 assert.equal(calls,1);
 for(const headers of [[['cookie','session=example']],[['range','bytes=0-1']],[['if-none-match','"v1"']]]){
  const response=await publicHttpRequest(request(url,headers),{authorize:async()=>true,resolver,send:async(_url,init)=>{assert.equal(init.cache,'no-store');assert.equal(init.cf,undefined);return new Response('ok');}});
  assert.equal(await response.text(),'ok');
 }
});
test('short identity transfers fail instead of returning a truncated successful file',async()=>{
 const res=await publicHttpRequest(request('https://example.com/asset.bin'),{authorize:async()=>true,resolver,send:async()=>new Response(new Uint8Array(3),{headers:{'content-length':'8'}})});
 await assert.rejects(res.arrayBuffer(),/Incomplete origin response/);
});

test('verified public asset cache saves repeat origin fetches and never bypasses authorization',async()=>{
 const bytes=new TextEncoder().encode('known asset');
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const url='https://taisei-project.github.io/taisei-web-test/data/'+hash;
 const stored=new Map();
 const cache={match:async key=>stored.get(key)?.clone(),put:async(key,value)=>{stored.set(key,value.clone());}};
 let calls=0;
 const send=async()=>{calls++;return new Response(bytes,{headers:{'content-length':String(bytes.length),'vary':'Accept-Encoding'}});};
 const deps={authorize:async()=>true,send,resolver,cache};
 assert.equal(await (await publicHttpRequest(request(url),deps)).text(),'known asset');
 const hit=await publicHttpRequest(request(url),deps);
 assert.equal(hit.headers.get('X-Chroma-Asset-Cache'),'hit');
 assert.equal(hit.headers.get('Cache-Control'),'no-store');
 assert.equal(await hit.text(),'known asset');
 assert.equal(calls,1);
 assert.equal((await publicHttpRequest(request(url),{...deps,authorize:async()=>false})).status,401);
 assert.equal((await publicHttpRequest(request(url),{...deps,resolver:{...resolver,resolve4:async()=>['127.0.0.1']}})).status,403);
 const bad=await publicHttpRequest(request(url.replace(hash,'b'.repeat(64))),deps);
 assert.equal(bad.status,502);assert.equal(bad.headers.get('X-Chroma-HTTP-Error'),'asset-integrity');
 assert.equal(stored.size,1);
});
test('Taisei native transport validates a full binary response before handing it to Scramjet',async()=>{
 const bytes=new TextEncoder().encode('complete resource');
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const url=new URL('https://taisei-project.github.io/taisei-web-test/data/'+hash);
 const envelope=body=>new Response(body,{headers:{'X-Chroma-HTTP-Meta':encodeURIComponent(JSON.stringify({status:200,statusText:'OK',headers:[]}))}});
 const t=new NativeHttpTransport({request:()=>assert.fail('unexpected fallback')},ticket,{send:async()=>envelope(bytes),diagnostic:()=>{}});
 const response=await t.request(url,'GET',null,[]);
 assert.ok(response.body instanceof ArrayBuffer);
 assert.deepEqual(new Uint8Array(response.body),bytes);
 assert.ok(response.headers.some(([key,val])=>key==='content-length'&&val===String(bytes.length)));
 const bad=new NativeHttpTransport({request:()=>assert.fail('unexpected fallback')},ticket,{send:async()=>envelope('bad bytes'),diagnostic:()=>{}});
 await assert.rejects(bad.request(url,'GET',null,[]),/integrity check failed/);
});

test('real Taisei fixture passes identity transfer and receives its own bounded allowance',async()=>{
 const hash='0a7165f6259d57c899e8241330a87a50c07e386f7eb658b8af0b8d03ea0bdf4b';
 const bytes=Buffer.from('QHNwcml0ZV9jb3VudCA9IDMzCgptYWluID0gMCAxIDIgMyA0IDUgNiA3IDggOSAxMCAxMSAxMiAxMyAxNCAxNSAxNiAxNyAxOCAxOSAyMCAyMSAyMiAyMyAyNCAyNSAyNiAyNyAyOCAyOSAzMCAzMSAzMgo=','base64');
 const url='https://taisei-project.github.io/taisei-web-test/data/'+hash;
 const scopes=[];
 const result=await publicHttpRequest(request(url),{authorize:async(_ticket,game)=>{scopes.push(game);return true;},resolver,send:async(_target,init)=>{
  assert.equal(init.headers.get('accept-encoding'),'identity');
  return new Response(bytes,{headers:{'content-length':String(bytes.length)}});
 }});
 assert.equal(result.status,200);
 assert.deepEqual(Buffer.from(await result.arrayBuffer()),bytes);
 assert.deepEqual(scopes,[true]);
});
test('expired HTTP transport reports reconnect once without sending more requests',async()=>{
 let calls=0,notified=0;
 const t=new NativeHttpTransport({request:()=>assert.fail('unexpected fallback')},ticket,{send:async()=>{calls++;return new Response(null,{status:401});},diagnostic:()=>{},onSessionExpired:()=>{notified++;}});
 for(let i=0;i<4;i++)await assert.rejects(t.request(new URL('https://example.com/'),'GET',null,[]),/Reconnect in Chroma/);
 assert.equal(calls,1);
 assert.equal(notified,1);
});


test('media HEAD preserves full resource size without consuming a body allowance',async()=>{
 const req=new Request(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',headers:{origin:BACKEND_BROWSER_ORIGIN,authorization:'Bearer '+ticket},body:JSON.stringify({url:'https://cdn.example.com/movie.mp4',method:'HEAD',headers:[]})});
 const res=await publicHttpRequest(req,{authorize:async()=>true,resolver,send:async(_url,init)=>{
  assert.equal(init.method,'HEAD');
  return new Response(null,{headers:{'content-length':'100000000','content-type':'video/mp4','accept-ranges':'bytes'}});
 }});
 assert.equal(res.status,200);
 const meta=JSON.parse(decodeURIComponent(res.headers.get('X-Chroma-HTTP-Meta')));
 assert.ok(meta.headers.some(([name,value])=>name==='content-length'&&value==='100000000'));
 assert.equal((await res.arrayBuffer()).byteLength,0);
});

test('native media ranges retain identity bytes and seek metadata above the ordinary asset cap',async()=>{
 const length=9*1024*1024;
 const res=await publicHttpRequest(request('https://cdn.example.com/movie.mp4',[['range','bytes=0-'+(length-1)]]),{authorize:async()=>true,resolver,send:async(_url,init)=>{
  assert.equal(init.headers.get('accept-encoding'),'identity');
  assert.equal(init.headers.get('range'),'bytes=0-'+(length-1));
  return new Response(new Uint8Array(length),{status:206,headers:{'content-type':'video/mp4','content-length':String(length),'content-range':'bytes 0-'+(length-1)+'/100000000','accept-ranges':'bytes'}});
 }});
 assert.equal(res.status,200);
 const transport=new NativeHttpTransport({request:()=>assert.fail('media range should stay native')},ticket,{send:async()=>res});
 const result=await transport.request(new URL('https://cdn.example.com/movie.mp4'),'GET',null,[['range','bytes=0-'+(length-1)]]);
 assert.equal(result.status,206);
 assert.ok(result.headers.some(([name,value])=>name==='content-length'&&value===String(length)));
 assert.ok(result.headers.some(([name])=>name==='content-range'));
 assert.equal((await new Response(result.body).arrayBuffer()).byteLength,length);
});

test('compressed partial responses are refused rather than corrupting byte offsets',async()=>{
 const res=await publicHttpRequest(request('https://cdn.example.com/movie.mp4',[['range','bytes=0-2']]),{authorize:async()=>true,resolver,send:async()=>new Response(new Uint8Array(3),{status:206,headers:{'content-type':'video/mp4','content-encoding':'gzip','content-range':'bytes 0-2/100'}})});
 assert.equal(res.status,502);
 assert.equal(res.headers.get('X-Chroma-HTTP-Error'),'range-encoding');
});

test('media range allowance stays bounded and does not apply to ordinary files',async()=>{
 for(const [type,length] of [['video/mp4',33*1024*1024],['application/octet-stream',9*1024*1024]]){
  const res=await publicHttpRequest(request('https://cdn.example.com/file',[['range','bytes=0-'+(length-1)]]),{authorize:async()=>true,resolver,send:async()=>new Response(new Uint8Array(1),{status:206,headers:{'content-type':type,'content-length':String(length)}})});
  assert.equal(res.status,413);
 }
});


test('native request rejection identifies the exact validation limit without disclosing credentials',async()=>{
 const send=()=>assert.fail('invalid input must not contact origin');
 const options={authorize:async()=>true,resolver,send};
 const longUrl='https://example.com/?q='+'x'.repeat(4000);
 const checks=[[longUrl,[],'url-limit'],['https://example.com/',Array.from({length:17},()=>['accept','*/*']),'header-count-limit'],['https://example.com/',[['cookie','x'.repeat(8193)]],'header-size-limit']];
 for(const [url,headers,reason] of checks){
  const res=await publicHttpRequest(request(url,headers),options);
  assert.equal(res.status,400);
  assert.equal(res.headers.get('X-Chroma-HTTP-Error'),reason);
 }
 const diagnostics=[];
 const transport=new NativeHttpTransport({request:()=>assert.fail('must not bypass validation')},ticket,{send:async()=>new Response(null,{status:400,headers:{'X-Chroma-HTTP-Error':'header-size-limit'}}),diagnostic:entry=>diagnostics.push(entry)});
 await assert.rejects(transport.request(new URL('https://example.com/private?secret=example'),'GET',null,[]),error=>error.message==='Invalid public HTTP request for example.com (header-size-limit).');
 assert.equal(diagnostics[0].reason,'request-rejected-header-size-limit');
 assert.ok(!JSON.stringify(diagnostics).includes('secret'));
});


test('external JavaScript reaches the rewriter as a complete buffer',async()=>{
 const source=new TextEncoder().encode('const message = "complete script";');
 const url='https://example.com/app.js';
 const res=await publicHttpRequest(request(url),{authorize:async()=>true,resolver,send:async()=>new Response(source,{headers:{'content-type':'application/javascript; charset=utf-8','content-length':String(source.length)}})});
 assert.equal(res.status,200);
 const transport=new NativeHttpTransport({request:()=>assert.fail('unexpected fallback')},ticket,{send:async()=>res});
 const result=await transport.request(new URL(url),'GET',null,[]);
 assert.ok(result.body instanceof ArrayBuffer);
 assert.deepEqual(new Uint8Array(result.body),source);
});

test('incomplete identity JavaScript fails before reaching the parser',async()=>{
 const url='https://example.com/app.js';
 const res=await publicHttpRequest(request(url),{authorize:async()=>true,resolver,send:async()=>new Response('const x="',{headers:{'content-type':'text/javascript','content-length':'100'}})});
 assert.equal(res.status,502);
 assert.equal(res.headers.get('X-Chroma-HTTP-Error'),'script-length');
});


test('large JavaScript bundles stream to the controller above the ordinary 8 MiB limit',async()=>{
 const length=9*1024*1024;
 const source=new Uint8Array(length);source[0]=65;source[length-1]=90;
 const url='https://example.com/s/js/bundle';
 for(const compressed of [false,true]){
  const res=await publicHttpRequest(request(url),{authorize:async()=>true,resolver,send:async(_url,init)=>{
   assert.equal(init.headers.get('accept-encoding'),'identity');
   return new Response(source,{headers:{'content-type':'application/javascript','content-length':String(compressed?100:length),...(compressed?{'content-encoding':'gzip'}:{})}});
  }});
  assert.equal(res.status,200);
  const transport=new NativeHttpTransport({request:()=>assert.fail('unexpected fallback')},ticket,{send:async()=>res});
  const result=await transport.request(new URL(url),'GET',null,[]);
  assert.ok(result.body instanceof ArrayBuffer);
  assert.deepEqual(new Uint8Array(result.body),source);
 }
});

test('oversized scripts retain a hard cap and non-script downloads keep their original cap',async()=>{
 for(const [type,length] of [['application/javascript',25*1024*1024],['application/octet-stream',9*1024*1024]]){
  const res=await publicHttpRequest(request('https://example.com/download'),{authorize:async()=>true,resolver,send:async()=>new Response(new Uint8Array(1),{headers:{'content-type':type,'content-length':String(length)}})});
  assert.equal(res.status,413);
  if(type==='application/javascript')assert.equal(res.headers.get('X-Chroma-HTTP-Error'),'script-size-limit');
 }
});

test('large interrupted scripts never return a successful buffer to the rewriter',async()=>{
 const url='https://example.com/app.js';
 const res=await publicHttpRequest(request(url),{authorize:async()=>true,resolver,send:async()=>new Response('const x="',{headers:{'content-type':'text/javascript','content-length':String(9*1024*1024)}})});
 const transport=new NativeHttpTransport({request:()=>assert.fail('unexpected fallback')},ticket,{send:async()=>res,diagnostic:()=>{}});
 await assert.rejects(transport.request(new URL(url),'GET',null,[]),error=>error.message==='JavaScript download failed for example.com.');
});
