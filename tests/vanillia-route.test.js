import test from 'node:test';
import assert from 'node:assert/strict';
import {vanilliaRoute} from '../cloudflare/vanillia-route.js';
import {APP_ORIGIN,versionOrigin} from '../public/browser-policy.js';
const origin=versionOrigin('987d1263-f8a0-4591-a794-8d956e10dc86');
const ticket='a'.repeat(43);
const auth=value=>value===ticket;
const never=()=>{throw Error('Unexpected upstream');};
const request=(target,options={})=>new Request(origin+'/vanillia?url='+encodeURIComponent(target),options);
test('VanilliaPXY is isolated and refuses unauthorized or unapproved requests',async()=>{
 assert.equal((await vanilliaRoute(request('https://example.com/'),auth,never)).status,401);
 assert.equal((await vanilliaRoute(request('https://127.0.0.1/'),auth,never)).status,403);
 assert.equal((await vanilliaRoute(request('https://example.com/',{method:'POST'}),auth,never)).status,405);
 assert.equal((await vanilliaRoute(new Request(APP_ORIGIN+'/vanillia'),auth,never)).status,404);
});
test('authenticated launch uses partitioned host-only cookie',async()=>{
 const response=await vanilliaRoute(new Request(origin+'/vanillia/start',{method:'POST',headers:{origin,'sec-fetch-site':'same-origin','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({url:'https://example.com/',ticket})}),auth,never);
 assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=None; Partitioned/);
 const result=await response.json();assert.equal(result.location,'/vanillia?url=https%3A%2F%2Fexample.com%2F');assert.ok(!result.location.includes(ticket));
});
test('upstream receives no session credentials',async()=>{
 const response=await vanilliaRoute(request('https://example.com/',{headers:{cookie:'__Host-chroma_vanillia='+ticket,authorization:'Bearer test'}}),auth,req=>{
  assert.equal(req.headers.get('cookie'),null);assert.equal(req.headers.get('authorization'),null);
  return new Response('Example Domain',{headers:{'set-cookie':'upstream=secret'}});
 });
 assert.equal(response.status,200);assert.equal(response.headers.get('set-cookie'),null);
});
test('off-list redirect is refused',async()=>{
 const response=await vanilliaRoute(request('https://example.com/',{headers:{cookie:'__Host-chroma_vanillia='+ticket}}),auth,()=>Response.redirect('https://unapproved.example/',302));
 assert.equal(response.status,403);
});

test('launch bridge is embeddable by Chroma only and does not contain a ticket',async()=>{
 const response=await vanilliaRoute(new Request(origin+'/vanillia/launch'),auth,never);
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-security-policy'),/frame-ancestors https:\/\/chroma-staging/);
 assert.match(await response.text(),/\/vanillia\/launch\.js/);
});
test('cross-site and null origins cannot exchange browser tickets',async()=>{
 for(const source of ['null',APP_ORIGIN,'https://other.example']){
  const response=await vanilliaRoute(new Request(origin+'/vanillia/start',{method:'POST',headers:{origin:source,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({url:'https://example.com/',ticket})}),auth,never);
  assert.equal(response.status,403);
 }
});

test('canonical public Google redirects preserve the validated destination and increment the hop count',async()=>{
 const headers={cookie:'__Host-chroma_vanillia='+ticket};
 const target='https://www.google.com/webhp';
 for(const location of [target,origin+'/vanillia?url='+encodeURIComponent(target),'/webhp']){
  const response=await vanilliaRoute(request('https://www.google.com/',{headers}),auth,()=>new Response(null,{status:302,headers:{location}}));
  assert.equal(response.status,302);
  const next=new URL(response.headers.get('location'));
  assert.equal(next.origin,origin);assert.equal(next.searchParams.get('url'),target);assert.equal(next.searchParams.get('__vanillia_redirects'),'1');
 }
});
test('consent and verification redirects give a useful explanation without forwarding them',async()=>{
 for(const [target,expected] of [['https://consent.google.com/m?continue=secret','privacy consent'],['https://www.google.com/sorry/index?continue=secret','verification'],['https://accounts.google.com/ServiceLogin?token=secret','verification'],['https://unapproved.example/?token=secret','unapproved.example']]){
  const response=await vanilliaRoute(request('https://www.google.com/',{headers:{cookie:'__Host-chroma_vanillia='+ticket}}),auth,()=>Response.redirect(origin+'/vanillia?url='+encodeURIComponent(target),302));
  assert.equal(response.status,403);
  const message=await response.text();assert.ok(message.includes(expected));assert.ok(!message.includes('secret'));assert.equal(response.headers.get('location'),null);
 }
});

test('upstream Google form convention works without accepting relay parameters',async()=>{
 const url=origin+'/vanillia?q=example+search&hl=en&server=untrusted';
 const response=await vanilliaRoute(new Request(url,{headers:{cookie:'__Host-chroma_vanillia='+ticket}}),auth,req=>{
  const target=new URL(new URL(req.url).searchParams.get('url'));
  assert.equal(target.origin,'https://www.google.com');assert.equal(target.pathname,'/search');
  assert.equal(target.searchParams.get('q'),'example search');assert.equal(target.searchParams.get('hl'),'en');assert.equal(target.searchParams.has('server'),false);
  return new Response('Results');
 });
 assert.equal(response.status,200);
});
test('icon routes use the authenticated validated public route',async()=>{
 const headers={cookie:'__Host-chroma_vanillia='+ticket};
 const response=await vanilliaRoute(new Request(origin+'/api/icon?url=https%3A%2F%2Fexample.com%2F',{headers}),auth,never);
 assert.equal(response.status,200);
 assert.equal((await response.json()).icon,'/favicon?url=https%3A%2F%2Fexample.com%2F');
 const icon=await vanilliaRoute(new Request(origin+'/favicon?url=https%3A%2F%2Fexample.com%2F',{headers}),auth,req=>{
  assert.equal(new URL(req.url).searchParams.get('url'),'https://example.com/favicon.ico');
  return new Response('icon');
 });
 assert.equal(icon.status,200);
 assert.equal((await vanilliaRoute(new Request(origin+'/favicon?url=https%3A%2F%2F127.0.0.1%2F',{headers}),auth,never)).status,403);
});
test('iframe errors report to the app without leaking redirect query values',async()=>{
 const response=await vanilliaRoute(request('https://www.google.com/',{headers:{cookie:'__Host-chroma_vanillia='+ticket,'sec-fetch-dest':'iframe'}}),auth,()=>Response.redirect('https://consent.google.com/?token=secret',302));
 assert.equal(response.status,403);assert.match(response.headers.get('content-type'),/text\/html/);
 const html=await response.text();assert.match(html,/chroma-vanillia-launch/);assert.match(html,/privacy consent/);assert.ok(!html.includes('secret'));
});
test('Auto selects Vanillia for enabled pages, official embeds for video and direct for other public sites',async()=>{
 const {chooseBrowserEngine}=await import('../public/browser.js');
 assert.equal(chooseBrowserEngine('https://www.google.com/search?q=example'),'vanillia');
 assert.equal(chooseBrowserEngine('https://www.youtube.com/'),'vanillia');
 assert.equal(chooseBrowserEngine('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),'video');
 assert.equal(chooseBrowserEngine('https://www.wikipedia.org/'),'direct');
 assert.equal(chooseBrowserEngine('https://accounts.google.com/'),'external');
 assert.equal(chooseBrowserEngine('https://127.0.0.1/'),'external');
});
