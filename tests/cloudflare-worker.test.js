import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.js';

test('health checks D1 and reports disabled authentication', async () => {
 const env={DB:{prepare(sql){assert.match(sql,/SELECT id FROM accounts/);return {first:async()=>null};}},AUTH_ENABLED:'false'};
 const response=await worker.fetch(new Request('https://chroma.test/api/health'),env);
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{ok:true,mode:'staging',authEnabled:false,browserHost:'cloudflare'});
});
test('authentication remains disabled by default', async () => {
 const response=await worker.fetch(new Request('https://chroma.test/api/me'),{});
 assert.equal(response.status,503);
});
test('static frontend uses only its own assets binding', async () => {
 const req=new Request('https://chroma.test/');
 const response=await worker.fetch(req,{ASSETS:{fetch:async r=>{assert.equal(r,req);return new Response('Chroma');}}});
 assert.equal(await response.text(),'Chroma');
});
test('login shortcut redirects to the same site', async () => {
 const response=await worker.fetch(new Request('https://chroma.test/login'),{});
 assert.equal(response.headers.get('location'),'https://chroma.test/');
});

test('explicit Netlify cutover fails closed when the bridge is not configured',async()=>{
 const env={DB:{prepare(){return {first:async()=>null};}},AUTH_ENABLED:'true',CHROMA_BROWSER_NETLIFY:'true'};
 const request=new Request('https://chroma.test/api/health');
 assert.equal((await (await worker.fetch(request,env)).json()).browserHost,'unavailable');
 assert.equal((await (await worker.fetch(request,{...env,CHROMA_BROWSER_BRIDGE_SECRET:'x'.repeat(43)})).json()).browserHost,'netlify');
 assert.equal((await (await worker.fetch(request,{...env,CHROMA_BROWSER_BRIDGE_SECRET:'short'})).json()).browserHost,'unavailable');
 assert.equal((await (await worker.fetch(request,{...env,CHROMA_BROWSER_NETLIFY:'false'})).json()).browserHost,'cloudflare');
});

test('dedicated backend selection does not depend on a Netlify secret',async()=>{
 const env={DB:{prepare(){return {first:async()=>null};}},AUTH_ENABLED:'true',CHROMA_BROWSER_NETLIFY:'true',CHROMA_BROWSER_BACKEND:'true'};
 const result=await worker.fetch(new Request('https://chroma.test/api/health'),env);
 assert.equal((await result.json()).browserHost,'backend');
});
