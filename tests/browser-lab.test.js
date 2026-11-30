import test from 'node:test';
import assert from 'node:assert/strict';
import {browserLab,LAB_HOST} from '../cloudflare/browser-lab.js';
const origin='https://'+LAB_HOST;
const unexpected=()=>{throw Error('Unexpected fetch');};
const assets={fetch:unexpected};

test('lab rejects app API and arbitrary destinations',async()=>{
 for(const path of ['/api/me','/api/admin/accounts','/browser-lab/fixture?url=https://other.test','/browser-lab/view/anything']){
  const res=await browserLab(new Request(origin+path),assets,unexpected);
  assert.equal(res.status,404);
 }
 assert.equal((await browserLab(new Request('https://chroma-staging.perissological.workers.dev/browser-lab/fixture'),assets,unexpected)).status,404);
});
test('fixture fetch has a fixed upstream and never follows redirects',async()=>{
 const res=await browserLab(new Request(origin+'/browser-lab/fixture'),assets,async(url,options)=>{
  assert.equal(url,'https://example.com/');
  assert.equal(options.redirect,'error');
  return new Response('<h1>Example Domain</h1>',{headers:{'content-type':'text/html'}});
 });
 assert.equal(res.status,200);
 assert.equal((await res.json()).body,'<h1>Example Domain</h1>');
});
