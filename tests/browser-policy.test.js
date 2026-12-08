import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAddress,allowedAddress,allowedHost,versionOrigin,isBrowserOrigin,pushAddress,stepAddress,BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';
test('address and search parsing',()=>{assert.equal(parseAddress('example.com'),'https://example.com/');assert.equal(parseAddress('hello world'),'https://www.google.com/search?q=hello%20world');for(const s of ['javascript:alert(1)','file:///etc/passwd','https://user:pass@example.com','https://example.com:444'])assert.equal(parseAddress(s),null);});
test('public destinations and isolated origins',()=>{assert.equal(allowedAddress('https://www.google.com/search'),true);for(const s of ['https://localhost','https://127.0.0.1','https://example.com.evil.test','https://10.0.0.1','https://169.254.169.254','https://[::1]','https://foo.internal','https://chroma-staging.perissological.workers.dev','https://example.com:444','https://user@example.com'])assert.equal(allowedAddress(s),false);assert.equal(allowedHost('example.com.'),true);assert.equal(allowedAddress('https://www.reddit.com/'),true);assert.equal(allowedAddress('https://www.youtube.com/'),true);assert.equal(isBrowserOrigin(versionOrigin('12345678-abcd-1234-abcd-123456789abc')),true);assert.equal(isBrowserOrigin('https://chroma-staging.perissological.workers.dev'),false);});
test('tab-local history truncates forward entries',()=>{const tab={entries:[],index:-1};pushAddress(tab,'a');pushAddress(tab,'b');assert.ok(stepAddress(tab,-1));pushAddress(tab,'c');assert.deepEqual(tab.entries,['a','c']);assert.equal(stepAddress(tab,1),false);});

import {browserRuntime} from '../cloudflare/browser-runtime.js';
test('isolated runtime serves the canonical directory and does not expose account APIs',async()=>{const origin='https://12345678-chroma-staging.perissological.workers.dev';const paths=[];const env={AUTH_ENABLED:'true',ASSETS:{fetch:async req=>{paths.push(new URL(req.url).pathname);return new Response('shell',{headers:{'X-Frame-Options':'DENY','Set-Cookie':'x=y'}});}}};const res=await browserRuntime(new Request(origin+'/browser-runtime/'),env);assert.equal(res.status,200);assert.equal(res.headers.get('X-Frame-Options'),null);assert.equal(res.headers.get('Set-Cookie'),null);assert.deepEqual(paths,['/browser-runtime/']);assert.equal((await browserRuntime(new Request(origin+'/api/me'),env)).status,404);assert.equal((await browserRuntime(new Request(origin+'/wisp/'+'a'.repeat(43)+'/'),env)).status,403);});

test('isolated runtime permits JavaScript compilation without relaxing the main app',async()=>{const origin='https://12345678-chroma-staging.perissological.workers.dev';const env={AUTH_ENABLED:'true',ASSETS:{fetch:async()=>new Response('shell')}};const response=await browserRuntime(new Request(origin+'/browser-runtime/'),env);assert.match(response.headers.get('Content-Security-Policy'),/script-src 'self' 'unsafe-eval'/);assert.doesNotMatch(response.headers.get('Content-Security-Policy'),/frame-ancestors/);assert.match(response.headers.get('Content-Security-Policy'),/default-src 'none'/);});

import {initializeEngine} from '../public/browser-runtime/startup.js';
test('Scramjet initializes its database before the service worker can read it',async()=>{
 const calls=[];let storesReady=false;const registration={active:true};
 const result=await initializeEngine({
  initialize:async()=>{calls.push('initialize');await Promise.resolve();storesReady=true;},
  register:async()=>{assert.equal(storesReady,true);calls.push('register');return registration;},
  activate:async reg=>{assert.equal(reg,registration);calls.push('activate');}
 });
 assert.equal(result,registration);assert.deepEqual(calls,['initialize','register','activate']);
});
test('a failed database initialization never starts the service worker',async()=>{
 await assert.rejects(initializeEngine({initialize:async()=>{throw Error('Database unavailable');},register:()=>assert.fail('worker registered before database ready'),activate:()=>assert.fail('worker activated')}),/Database unavailable/);
});
test('startup module is available on the isolated runtime origin',async()=>{
 const env={AUTH_ENABLED:'true',ASSETS:{fetch:async()=>new Response('module')}};
 const res=await browserRuntime(new Request('https://12345678-chroma-staging.perissological.workers.dev/browser-runtime/startup.js'),env);
 assert.equal(res.status,200);
});

import {useLocalSuffixList} from '../scripts/scramjet-psl.js';
test('Scramjet uses native same-origin fetch for the pinned public suffix list',()=>{
 const before='async function d(e){return await e.fetch("https://publicsuffix.org/list/public_suffix_list.dat")}';
 const after=useLocalSuffixList(before);
 assert.match(after,/globalThis\.fetch\(new URL\("\/assets\/scramjet\/public_suffix_list\.dat"/);
 assert.doesNotMatch(after,/publicsuffix\.org/);
 assert.throws(()=>useLocalSuffixList('unrecognized bundle'),/changed upstream/);
});
test('public suffix list is served from the isolated browser runtime',async()=>{
 const env={AUTH_ENABLED:'true',ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname)}};
 const res=await browserRuntime(new Request('https://12345678-chroma-staging.perissological.workers.dev/assets/scramjet/public_suffix_list.dat'),env);
 assert.equal(res.status,200);
 assert.equal(await res.text(),'/assets/scramjet/public_suffix_list.dat');
});

import {awaitLibcurlWasm} from '../scripts/libcurl-wasm.js';
test('Libcurl transport waits for embedded WASM before constructing its session',async()=>{
 const source='async function init(){\n    libcurl.set_websocket(this.wisp);\n    this.session = new libcurl.HTTPSession({});\n}';
 const patched=awaitLibcurlWasm(source);
 const calls=[];let ready=false;
 const libcurl={load_wasm:async()=>{calls.push('wasm');await Promise.resolve();ready=true;},set_websocket:()=>{assert.equal(ready,true);calls.push('socket');},HTTPSession:class{constructor(){assert.equal(ready,true);calls.push('session');}}};
 const init=new Function('libcurl',patched+'\nreturn init;')(libcurl);
 await init.call({wisp:'wss://example.com/'});
 assert.deepEqual(calls,['wasm','socket','session']);
 assert.throws(()=>awaitLibcurlWasm('unrecognized bundle'),/changed upstream/);
});

import {normalizeEngine,enginePath} from '../public/browser.js';
test('Scramjet 2.1 is the default while explicit engine choices remain available',()=>{
 assert.equal(normalizeEngine('scramjet2'),'scramjet2');
 assert.equal(normalizeEngine(null),'scramjet2');
 assert.equal(normalizeEngine('unknown'),'scramjet2');
 assert.equal(normalizeEngine('scramjet'),'scramjet');
 assert.equal(normalizeEngine('ultraviolet'),'ultraviolet');
 assert.equal(enginePath(null),'/browser-v2/');
 assert.equal(enginePath('scramjet2'),'/browser-v2/');
 assert.equal(enginePath('scramjet'),'/browser-runtime/');
 assert.equal(enginePath('ultraviolet'),'/browser-runtime/');
});
test('Scramjet 2.1 runtime serves only static engine assets, not unhandled proxy routes',async()=>{
 const origin='https://12345678-chroma-staging.perissological.workers.dev';
 const env={AUTH_ENABLED:'true',ASSETS:{fetch:async()=>new Response('asset')}};
 for(const path of ['/browser-v2/','/browser-v2/runtime.js','/browser-v2/sw.js','/assets/scramjet2/controller.api.js','/assets/scramjet2/scramjet.wasm','/assets/scramjet2/epoxy-client.mjs','/assets/scramjet2/libcurl-client.mjs','/assets/scramjet2/scramjet-utils.js'])assert.equal((await browserRuntime(new Request(origin+path),env)).status,200,path);
 for(const path of ['/browser-v2/view/example','/api/me'])assert.equal((await browserRuntime(new Request(origin+path),env)).status,404,path);
 assert.equal((await browserRuntime(new Request('https://chroma-staging.perissological.workers.dev/browser-v2/'),env)).status,404);
});

test('nested browser shells permit embedding while non-shell assets retain ancestor restrictions',async()=>{
 const origin='https://12345678-chroma-staging.perissological.workers.dev';
 const env={AUTH_ENABLED:'true',ASSETS:{fetch:async()=>new Response('asset',{headers:{'X-Frame-Options':'DENY'}})}};
 for(const path of ['/browser-v2/','/browser-runtime/']){const r=await browserRuntime(new Request(origin+path),env);assert.equal(r.headers.get('X-Frame-Options'),null);assert.doesNotMatch(r.headers.get('Content-Security-Policy'),/frame-ancestors/);}
 const asset=await browserRuntime(new Request(origin+'/browser-v2/runtime.js'),env);assert.match(asset.headers.get('Content-Security-Policy'),/frame-ancestors https:\/\/chroma-staging/);
});

test('dedicated backend is an exact isolated origin and not a browsing destination',()=>{
 assert.equal(isBrowserOrigin(BACKEND_BROWSER_ORIGIN),true);
 assert.equal(allowedAddress(BACKEND_BROWSER_ORIGIN),false);
 assert.equal(isBrowserOrigin(BACKEND_BROWSER_ORIGIN+'.evil.test'),false);
});
test('backend ticket verification stays delegated and denied tickets cannot connect',async()=>{
 let calls=0;
 const {default:backend}=await import('../cloudflare/backend-entry.js');
 const env={CHROMA_AUTH:{consumeTicket:async()=>{calls++;return false;},fetch:()=>assert.fail('must not fetch assets for Wisp')}};
 const req=new Request(BACKEND_BROWSER_ORIGIN+'/wisp/'+'x'.repeat(43)+'/',{headers:{origin:BACKEND_BROWSER_ORIGIN,upgrade:'websocket'}});
 assert.equal((await backend.fetch(req,env)).status,401);
 assert.equal(calls,1);
 assert.equal((await backend.fetch(new Request(BACKEND_BROWSER_ORIGIN+'/api/me'),env)).status,404);
 assert.equal((await backend.fetch(new Request('https://wrong.example.com/'),env)).status,404);
});

test('inline data fetches are permitted only for isolated browser workers and the v2 controller shell',async()=>{
 const env={AUTH_ENABLED:'true',ASSETS:{fetch:async()=>new Response('asset')}};
 for(const path of ['/browser-runtime/sw.js','/browser-v2/sw.js','/browser-v2/','/browser-v2/index.html']){
  const response=await browserRuntime(new Request(BACKEND_BROWSER_ORIGIN+path),env);
  assert.equal(response.status,200);
  assert.match(response.headers.get('Content-Security-Policy'),path.startsWith('/browser-v2/')&&!path.endsWith('/sw.js')?/connect-src 'self' wss: data: blob:;/:/connect-src 'self' wss: data:;/);
  assert.match(response.headers.get('Content-Security-Policy'),/script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval';/);
 }
 for(const path of ['/browser-runtime/','/browser-v2/runtime.js','/assets/scramjet/scramjet.all.js']){
  const response=await browserRuntime(new Request(BACKEND_BROWSER_ORIGIN+path),env);
  assert.match(response.headers.get('Content-Security-Policy'),/connect-src 'self' wss:;/);
 }
 assert.equal((await browserRuntime(new Request(BACKEND_BROWSER_ORIGIN+'/api/me'),env)).status,404);
});

test('Blob connections are confined to the v2 controller document',async()=>{
 const env={AUTH_ENABLED:'true',ASSETS:{fetch:async()=>new Response('asset')}};
 for(const path of ['/browser-v2/','/browser-v2/index.html','/browser-v2/sw.js','/browser-runtime/','/browser-runtime/sw.js','/assets/scramjet2/controller.api.js']){
  const response=await browserRuntime(new Request(BACKEND_BROWSER_ORIGIN+path),env);
  const policy=response.headers.get('Content-Security-Policy');
  const connect=policy.split(';').find(v=>v.trim().startsWith('connect-src'));
  assert.equal(connect.includes('blob:'),path==='/browser-v2/'||path==='/browser-v2/index.html',path);
  assert.doesNotMatch(policy,/script-src[^;]*blob:/);
 }
});
