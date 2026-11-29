import test from 'node:test';
import assert from 'node:assert/strict';
import {readPreview,allowedAddress} from '../browser-preview.js';
import {newNavigation,pushNavigation,moveNavigation} from '../public/browser.js';
test('preview only accepts the fixed approved destination',async()=>{
 for(const url of ['http://example.com/','https://example.com.evil.test/','https://example.com/?next=x','http://127.0.0.1/','https://example.com@evil.test/']){
  assert.equal(allowedAddress(url),false);
  const result=await readPreview(url,()=>{throw Error('Unexpected upstream request');});
  assert.equal(result.status,403);
 }
});
test('preview requests fixed private service and returns passive text',async()=>{
 const result=await readPreview('https://example.com/',async(url,options)=>{
  assert.equal(url,'http://chroma-vanillia.railway.internal:8080/test');
  assert.equal(options.redirect,'error');
  return new Response('<h1>Example Domain</h1><p>A <b>test</b> page.</p><script>bad()</script>',{headers:{'content-type':'text/html'}});
 });
 assert.equal(result.status,200);
 assert.equal(result.title,'Example Domain');
 assert.ok(!JSON.stringify(result).includes('bad()'));
 assert.equal(result.paragraphs.length,1);
});
test('browser history is tab-local and truncates forward entries',()=>{
 const a=newNavigation('a'),b=newNavigation('z');
 pushNavigation(a,'b');assert.equal(moveNavigation(a,-1),'a');
 pushNavigation(a,'c');assert.equal(moveNavigation(a,1),null);
 assert.deepEqual(a.entries,['a','c']);assert.deepEqual(b.entries,['z']);
});
