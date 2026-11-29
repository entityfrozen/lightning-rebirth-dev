import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogEntry,searchCatalog} from '../catalog.js';
test('catalog adapters use fixed search routes and keep credentials server-side',async()=>{
 const result=await searchCatalog('movies','Test & query',{MOVIES_API_URL:'https://catalog.example',MOVIES_API_TOKEN:'test-token'},async (url,opts)=>{
  assert.equal(url.origin,'https://catalog.example');
  assert.equal(url.pathname,'/v1/search/');
  assert.equal(url.searchParams.get('q'),'Test & query');
  assert.equal(opts.headers['x-api-key'],'test-token');
  assert.equal(opts.redirect,'error');
  return new Response(JSON.stringify({titles:[{name:'Test',id:'tt1234567',source:'cinemeta',video_url:'/v1/video/secret/file.mp4'}]}));
 });
 assert.equal(result.status,200);
 assert.equal(result.items[0].url,'https://www.imdb.com/title/tt1234567/');
 assert.ok(!JSON.stringify(result).includes('secret'));
});
test('missing services and unsafe provider URLs fail closed',async()=>{
 assert.equal((await searchCatalog('music','song',{})).status,503);
 assert.equal((await searchCatalog('games','',{})).status,400);
 assert.equal(catalogEntry('music',{name:'Track',url:'javascript:alert(1)'}).url,null);
 assert.equal(catalogEntry('music',{name:'Track',url:'https://open.spotify.com/track/example'}).url,'https://open.spotify.com/track/example');
});
