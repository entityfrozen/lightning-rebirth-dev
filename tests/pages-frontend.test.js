import test from 'node:test';
import assert from 'node:assert/strict';
import pages from '../pages/worker.js';
import {PAGES_APP_ORIGIN,NEW_PAGES_APP_ORIGIN,APP_ORIGIN,browserParentOrigin,allowedHost} from '../public/browser-policy.js';

test('Pages forwards authenticated API calls without changing URL or CSRF origin',async()=>{
 const req=new Request(PAGES_APP_ORIGIN+'/api/account/state',{method:'POST',headers:{origin:PAGES_APP_ORIGIN,cookie:'lightning_session=test','content-type':'application/json'},body:'{}'});
 const res=await pages.fetch(req,{CHROMA_APP:{fetch:async request=>{
  assert.equal(request,req);assert.equal(request.headers.get('origin'),PAGES_APP_ORIGIN);assert.equal(request.headers.get('cookie'),'lightning_session=test');
  return new Response('ok',{headers:{'Set-Cookie':'lightning_session=test; Path=/; HttpOnly; Secure; SameSite=Lax'}});
 }}});
 assert.equal(res.status,200);assert.match(res.headers.get('Set-Cookie'),/HttpOnly/);
});
test('Pages refuses cross-origin writes, preview APIs and private browser ticket consumption',async()=>{
 const env={CHROMA_APP:{fetch:()=>assert.fail('must not forward')}};
 assert.equal((await pages.fetch(new Request(PAGES_APP_ORIGIN+'/api/login',{method:'POST',headers:{origin:'https://example.com'}}),env)).status,403);
 assert.equal((await pages.fetch(new Request('https://preview.chroma-9gn.pages.dev/api/me'),env)).status,403);
 assert.equal((await pages.fetch(new Request(PAGES_APP_ORIGIN+'/api/browser/consume'),env)).status,404);
});
test('browser parent selection permits only exact Chroma origins',()=>{
 assert.equal(browserParentOrigin('?parent=pages'),PAGES_APP_ORIGIN);assert.equal(browserParentOrigin('?parent=https://example.com'),APP_ORIGIN);
 assert.equal(allowedHost('chroma-9gn.pages.dev'),false);assert.equal(allowedHost('preview.chroma-9gn.pages.dev'),false);
});

test('new Pages hostname accepts same-origin API calls but rejects other origins',async()=>{
 const env={CHROMA_APP:{fetch:async req=>{assert.equal(new URL(req.url).origin,NEW_PAGES_APP_ORIGIN);return new Response('ok');}}};
 assert.equal((await pages.fetch(new Request(NEW_PAGES_APP_ORIGIN+'/api/me'),env)).status,200);
 assert.equal((await pages.fetch(new Request(NEW_PAGES_APP_ORIGIN+'/api/login',{method:'POST',headers:{origin:PAGES_APP_ORIGIN}}),env)).status,403);
 assert.equal(browserParentOrigin('?parent=new-pages'),NEW_PAGES_APP_ORIGIN);
 assert.equal(browserParentOrigin('?parent=pages'),PAGES_APP_ORIGIN);
 assert.equal(allowedHost('technowoglydocs.pages.dev'),false);
 assert.equal(allowedHost('preview.technowoglydocs.pages.dev'),false);
});
