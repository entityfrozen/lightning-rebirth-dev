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
 const response=await vanilliaRoute(new Request(origin+'/vanillia/start',{method:'POST',headers:{origin:APP_ORIGIN,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({url:'https://example.com/',ticket})}),auth,never);
 assert.equal(response.status,303);assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=None; Partitioned/);
 assert.ok(!response.headers.get('location').includes(ticket));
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
