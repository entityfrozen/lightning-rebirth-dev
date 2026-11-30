import test from 'node:test';
import assert from 'node:assert/strict';
import {WorkerTransport,decodeRelayMetadata} from '../public/browser-lab/lab.js';

const url=new URL('https://example.com/');
const header=encodeURIComponent(JSON.stringify({status:200,statusText:'OK',headers:[['content-type','text/plain']]}));
const ticket='a'.repeat(43);

test('relay response metadata is validated',()=>{
 assert.equal(decodeRelayMetadata(header).status,200);
 for(const value of [null,'bad','%','%7B%7D',encodeURIComponent(JSON.stringify({status:200,statusText:'OK',headers:[['a','b\nc']]}))])assert.throws(()=>decodeRelayMetadata(value),/Invalid browser response/);
});
test('transport preserves response contract without forwarding credentials',async()=>{
 const transport=new WorkerTransport(ticket,url.href,async(path,options)=>{
  assert.equal(options.credentials,'omit');
  assert.equal(options.headers.Authorization,'Bearer '+ticket);
  assert.equal(options.headers['X-Chroma-Accept'],'text/plain');
  assert.equal(options.headers.cookie,undefined);
  return new Response('hello',{headers:{'X-Chroma-Response':header}});
 });
 const result=await transport.request(url,'GET',null,[['accept','text/plain'],['cookie','secret']]);
 assert.equal(result.status,200);
 assert.equal(new TextDecoder().decode(result.body),'hello');
 assert.equal(transport.metrics.requests,1);
 assert.equal(transport.metrics.bytes,5);
});
test('transport blocks unsupported destinations and methods before making requests',async()=>{
 const transport=new WorkerTransport(ticket,url.href,()=>{throw Error('Unexpected fetch');});
 await assert.rejects(transport.request(new URL('https://127.0.0.1/'),'GET',null,[]),/not enabled/);
 await assert.rejects(transport.request(url,'POST',null,[]),/not enabled/);
 assert.equal(transport.metrics.requests,0);
});
test('transport reports errors and cancellation',async()=>{
 const transport=new WorkerTransport(ticket,url.href,async()=>new Response('Expired',{status:401}));
 await assert.rejects(transport.request(url,'GET',null,[]),/Transport HTTP 401/);
 assert.equal(transport.metrics.failed,1);
 assert.match(transport.documentStatus,/401/);
 transport.close();
 assert.equal(transport.abort.signal.aborted,true);
});
