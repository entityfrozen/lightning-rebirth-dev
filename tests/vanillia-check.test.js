import test from 'node:test';
import assert from 'node:assert/strict';
import {handleWorkerRequest} from 'vanilliapxy/worker';
import {checkVanillia} from '../cloudflare/vanillia-check.js';

test('VanilliaPXY Worker export loads and reports its runtime',async()=>{
 const res=await handleWorkerRequest(new Request('https://vanillia-check.invalid/health'));
 assert.equal(res.status,200);
 assert.equal((await res.json()).runtime,'cloudflare');
});
test('compatibility check uses only the fixed public fixture',async()=>{
 const result=await checkVanillia(async req=>{
  const url=new URL(req.url);
  if(url.pathname==='/health')return Response.json({runtime:'cloudflare',version:'0.3.8'});
  assert.equal(url.searchParams.get('url'),'https://example.com/');
  return new Response('<h1>Example Domain</h1><script>test()</script>');
 });
 assert.equal(result.ok,true);
 assert.equal(result.runtime,'cloudflare');
 assert.equal(Object.hasOwn(result,'body'),false);
});
