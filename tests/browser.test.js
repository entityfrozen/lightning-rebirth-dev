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

import {resolveView} from '../public/browser.js';
test('ordinary HTTPS websites use a direct frame, never a proxy endpoint',()=>{
 assert.deepEqual(resolveView('https://www.example.org/docs'),{mode:'frame',url:'https://www.example.org/docs',src:'https://www.example.org/docs'});
 assert.equal(resolveView('https://example.com/').mode,'frame');
 assert.equal(resolveView('https://www.google.com/search?q=youtube').mode,'external');
});
test('YouTube watch URLs map only to official video embeds',()=>{
 assert.equal(resolveView('https://www.youtube.com/watch?v=dQw4w9WgXcQ').src,'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
 assert.equal(resolveView('https://youtu.be/dQw4w9WgXcQ').mode,'video');
 assert.equal(resolveView('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ').mode,'frame');
 assert.equal(resolveView('https://www.youtube.com/watch?v=bad').mode,'external');
});
test('insecure, credentialed, private and app URLs never enter embedded view',()=>{
 for(const input of ['http://example.org/','https://127.0.0.1/','https://[::1]/','https://db.railway.internal/','https://example.org:8080/','https://chroma.example.org/'])assert.equal(resolveView(input,'https://chroma.example.org').mode,'external');
 for(const input of ['javascript:alert(1)','https://user:pass@example.org/'])assert.equal(resolveView(input).mode,'invalid');
});

import {normalizeEngine,readEngine,writeEngine,engineRoute} from '../public/browser-engines.js';
test('engine preference is account-scoped, defaults to Scramjet and validates stored values',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 assert.equal(readEngine(storage,'a'),'scramjet');
 assert.equal(writeEngine(storage,'a','vanillia'),true);
 assert.equal(readEngine(storage,'a'),'vanillia');
 assert.equal(readEngine(storage,'b'),'scramjet');
 assert.equal(normalizeEngine('unknown'),'scramjet');
});
test('engine routing never claims an inactive runtime is running',()=>{
 assert.deepEqual(engineRoute('scramjet',{mode:'frame'}),{preferred:'scramjet',actual:'direct',fallback:true});
 assert.deepEqual(engineRoute('vanillia',{mode:'preview'}),{preferred:'vanillia',actual:'vanillia',fallback:false});
 assert.equal(engineRoute('vanillia',{mode:'frame'}).actual,'direct');
 assert.equal(engineRoute('direct',{mode:'preview'}).actual,'direct');
});

import {parseAddress} from '../public/browser.js';
test('address field accepts HTTPS, search text and explicit ports',()=>{
 assert.equal(parseAddress('example.org/docs'),'https://example.org/docs');
 assert.equal(parseAddress('example.org:8080'),'https://example.org:8080/');
 assert.equal(parseAddress('hello world'),'https://www.google.com/search?q=hello%20world');
 assert.equal(parseAddress('https://example.org/'),'https://example.org/');
});
test('address field rejects unsafe schemes and credentials',()=>{
 for(const value of ['javascript:alert(1)','data:text/html,x','https://u:p@example.org/','https://example.org bad',''])assert.equal(parseAddress(value),null);
});
