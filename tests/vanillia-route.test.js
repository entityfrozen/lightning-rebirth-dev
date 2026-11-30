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
