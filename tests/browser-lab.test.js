import test from 'node:test';
import assert from 'node:assert/strict';
import {browserLab,relay} from '../cloudflare/browser-lab.js';
import {APP_ORIGIN,versionOrigin,isBrowserOrigin,publicAddress} from '../public/browser-policy.js';

const origin=versionOrigin('987d1263-f8a0-4591-a794-8d956e10dc86');
const unexpected=()=>{throw Error('Unexpected fetch');};
const assets={fetch:unexpected};
const req=(dest,opts={})=>new Request(origin+'/browser-lab/relay?url='+encodeURIComponent(dest),{method:'POST',headers:{origin,authorization:'Bearer '+'a'.repeat(43),...opts}});

test('version host is distinct and only its browser routes are served',async()=>{
 assert.equal(origin,'https://987d1263-chroma-staging.perissological.workers.dev');
 assert.equal(isBrowserOrigin(origin),true);
 assert.equal(isBrowserOrigin(APP_ORIGIN),false);
 for(const path of ['/api/me','/api/admin/accounts','/browser-lab/view/anything'])assert.equal((await browserLab(new Request(origin+path),assets,null,unexpected)).status,404);
 assert.equal((await browserLab(new Request(APP_ORIGIN+'/browser-lab/'),assets,null,unexpected)).status,404);
});
test('only public configured destinations are enabled',()=>{
 for(const url of ['https://www.google.com/search?q=e','https://www.youtube.com/','https://example.com/'])assert.ok(publicAddress(url));
 for(const url of ['http://example.com/','https://127.0.0.1/','https://example.com.evil.test/','https://example.com@evil.test/','https://accounts.google.com/','https://www.google.com:8443/','https://www.youtube.com/signin',APP_ORIGIN])assert.equal(publicAddress(url),null);
});
test('relay rejects unauthorized calls, write methods, and unapproved destinations',async()=>{
 assert.equal((await relay(req('https://example.com/'),()=>false,unexpected)).status,401);
 assert.equal((await relay(req('https://example.com/',{'x-chroma-method':'POST'}),()=>true,unexpected)).status,405);
 assert.equal((await relay(req('https://evil.test/'),()=>true,unexpected)).status,403);
 assert.equal((await relay(req('https://example.com/',{origin:APP_ORIGIN}),()=>true,unexpected)).status,403);
});
test('relay forwards public response data without app credentials',async()=>{
 const response=await relay(req('https://example.com/',{cookie:'app=secret'}),()=>true,async(url,options)=>{
  assert.equal(url,'https://example.com/');assert.equal(options.redirect,'manual');
  assert.equal(options.headers.get('cookie'),null);assert.equal(options.headers.get('authorization'),null);
  return new Response('<h1>Example Domain</h1>',{headers:{'content-type':'text/html','set-cookie':'private=1'}});
 });
 assert.equal(response.status,200);
 const meta=JSON.parse(decodeURIComponent(response.headers.get('X-Chroma-Response')));
 assert.equal(meta.status,200);assert.equal(meta.headers.some(([name])=>name==='set-cookie'),false);
 assert.equal(await response.text(),'<h1>Example Domain</h1>');
});
test('relay rejects off-list redirects',async()=>{
 const response=await relay(req('https://example.com/'),()=>true,async()=>new Response(null,{status:302,headers:{location:'https://127.0.0.1/'}}));
 assert.equal(response.status,403);
});

test('relay resolves permitted relative redirects and ignores non-redirect Location headers',async()=>{
 const first=await relay(req('https://example.com/'),()=>true,async()=>new Response(null,{status:302,headers:{location:'/docs'}}));
 assert.equal(first.status,200);
 const meta=JSON.parse(decodeURIComponent(first.headers.get('X-Chroma-Response')));
 assert.deepEqual(meta.headers.find(([name])=>name==='location'),['location','https://example.com/docs']);
 const second=await relay(req('https://example.com/'),()=>true,async()=>new Response('OK',{headers:{location:'https://outside.test/'}}));
 assert.equal(second.status,200);
 assert.equal(JSON.parse(decodeURIComponent(second.headers.get('X-Chroma-Response'))).headers.some(([name])=>name==='location'),false);
});
test('blocked redirects identify the destination without revealing query data',async()=>{
 const response=await relay(req('https://www.google.com/search?q=e'),()=>true,async()=>new Response(null,{status:302,headers:{location:'https://consent.google.com/m?token=private'}}));
 assert.equal(response.status,403);
 assert.equal(await response.text(),'Redirect is outside the enabled sites: consent.google.com (consent page)');
});
