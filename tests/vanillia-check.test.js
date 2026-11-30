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

test('real upstream handler rewrites a fixture and its linked assets',async t=>{
 const native=globalThis.fetch;
 t.after(()=>{globalThis.fetch=native;});
 globalThis.fetch=async(url,options)=>{
  assert.equal(String(url),'https://example.com/');
  assert.equal(options.redirect,'manual');
  return new Response('<!doctype html><html><head><title>Example</title></head><body><h1>Example Domain</h1><a href="/next">Next</a><img src="/image.png"></body></html>',{headers:{'content-type':'text/html; charset=utf-8'}});
 };
 const result=await handleWorkerRequest(new Request('https://vanillia-check.invalid/vanillia?url=https%3A%2F%2Fexample.com%2F'));
 assert.equal(result.status,200);
 const html=await result.text();
 assert.match(html,/Example Domain/);
 assert.match(html,/data-vanillia-runtime/);
 assert.match(html,/vanillia\?url=https%3A%2F%2Fexample\.com%2Fnext/);
 assert.match(html,/vanillia\?url=https%3A%2F%2Fexample\.com%2Fimage\.png/);
});
