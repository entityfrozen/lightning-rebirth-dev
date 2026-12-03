import test from 'node:test';
import assert from 'node:assert/strict';
import {publicHttpRequest,publicIp} from '../cloudflare/public-http.js';
import {publicRequest,NativeHttpTransport} from '../public/browser-v2/native-transport.js';
import {BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';

const ticket='x'.repeat(43);
function request(url,headers=[],auth=ticket){return new Request(BACKEND_BROWSER_ORIGIN+'/api/public-http',{method:'POST',headers:{origin:BACKEND_BROWSER_ORIGIN,authorization:'Bearer '+auth,'content-type':'application/json'},body:JSON.stringify({url,method:'GET',headers})});}

test('HTTP endpoint cannot access private or reserved addresses',async()=>{
 for(const ip of ['127.0.0.1','10.1.2.3','169.254.169.254','100.64.0.1','192.168.1.1','::1','::ffff:127.0.0.1','fd00::1','fe80::1','2001:db8::1'])assert.equal(publicIp(ip),false,ip);
 assert.equal(publicIp('8.8.8.8'),true);assert.equal(publicIp('2606:4700::1111'),true);
 const send=()=>assert.fail('must not contact network');
 assert.equal((await publicHttpRequest(request('https://127.0.0.1/'),{authorize:async()=>true,send})).status,400);
 assert.equal((await publicHttpRequest(request('https://example.com/'),{authorize:async()=>false,send})).status,401);
 assert.equal((await publicHttpRequest(request('https://example.com/',[['Cookie','a=b']]),{authorize:async()=>true,send})).status,400);
 const dns=async()=>Response.json({Status:0,Answer:[{type:1,data:'10.1.2.3'}]});
 assert.equal((await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,send:dns})).status,403);
});
test('anonymous HTTPS assets preserve binary body and origin status without forwarding ticket',async()=>{
 const calls=[];
 const send=async(url,options)=>{
  if(url.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:url.searchParams.get('type')==='1'?[{type:1,data:'93.184.216.34'}]:[]});
  calls.push({url:String(url),options});
  return new Response(new Uint8Array([137,80,78,71]),{status:206,headers:{'content-type':'image/png','content-range':'bytes 0-3/4'}});
 };
 const res=await publicHttpRequest(request('https://example.com/p.png',[['accept','image/png']]),{authorize:async x=>x===ticket,send});
 assert.equal(res.status,200);assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[137,80,78,71]);
 const meta=JSON.parse(decodeURIComponent(res.headers.get('X-Chroma-HTTP-Meta')));
 assert.equal(meta.status,206);assert.ok(meta.headers.some(([k,v])=>k==='content-type'&&v==='image/png'));
 assert.equal(calls.length,1);assert.equal(calls[0].options.redirect,'manual');assert.equal(calls[0].options.headers.get('authorization'),null);
});
test('only anonymous GET and HEAD use the native path; protected requests remain on Wisp',async()=>{
 assert.equal(publicRequest(new URL('https://example.com/'),'GET',null,[['cookie','a=b']]),null);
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
  if(url.hostname==='cloudflare-dns.com')return Response.json({Status:0,Answer:[{type:1,data:'93.184.216.34'}]});
  return new Response('decoded text',{headers:{'content-encoding':'gzip','content-type':'text/plain'}});
 };
 const res=await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,send});
 assert.equal(res.status,200);assert.equal(await res.text(),'decoded text');
 const meta=JSON.parse(decodeURIComponent(res.headers.get('X-Chroma-HTTP-Meta')));
 assert.equal(meta.headers.some(([name])=>name==='content-encoding'),false);
});
test('DNS stage failures are visible and do not silently retry with Wisp',async()=>{
 const res=await publicHttpRequest(request('https://example.com/'),{authorize:async()=>true,send:async()=>{throw Error('DNS unavailable');}});
 assert.equal(res.status,502);assert.equal(res.headers.get('X-Chroma-HTTP-Error'),'dns');
 const t=new NativeHttpTransport({request:()=>assert.fail('unexpected Wisp fallback')},ticket,{send:async()=>res});
 await assert.rejects(t.request(new URL('https://example.com/'),'GET',null,[]),/Cloudflare HTTPS failed \(dns\)/);
});
