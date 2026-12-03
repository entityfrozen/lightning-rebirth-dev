import test from 'node:test';
import assert from 'node:assert/strict';
import {isPublicIPv4,resolvePublic} from '../netlify/server/public-socket.mjs';
import {NETLIFY_BROWSER_ORIGIN,isBrowserOrigin,allowedAddress} from '../public/browser-policy.js';
import {consumeBrowserTicket} from '../cloudflare/browser-runtime.js';

test('Netlify runtime is an exact isolated origin, never a browsing destination',()=>{
 assert.equal(isBrowserOrigin(NETLIFY_BROWSER_ORIGIN),true);
 assert.equal(isBrowserOrigin('https://another.netlify.app'),false);
 assert.equal(allowedAddress(NETLIFY_BROWSER_ORIGIN),false);
});
test('DNS results must be globally routable IPv4 addresses',async()=>{
 for(const ip of ['127.0.0.1','10.1.2.3','169.254.169.254','192.168.0.1','100.64.0.1','198.18.0.1','224.0.0.1','::1'])assert.equal(isPublicIPv4(ip),false,ip);
 assert.equal(isPublicIPv4('93.184.216.34'),true);
 const record=address=>({address,family:4});
 await assert.rejects(resolvePublic('www.example.com',async()=>[record('93.184.216.34'),record('127.0.0.1')]),/not allowed/);
 assert.equal(await resolvePublic('www.example.com',async()=>[record('93.184.216.34')]),'93.184.216.34');
});
test('ticket validation fails closed and consumes only valid active tickets',async()=>{
 assert.equal(await consumeBrowserTicket(null,'invalid'),false);
 const db={prepare(sql){
  assert.match(sql,/UPDATE browser_tickets SET uses=uses\+1/);
  assert.match(sql,/JOIN accounts/);
  return {bind(...args){
   assert.equal(args.length,4);
   assert.match(args[0],/^[a-f0-9]{64}$/);
   return {first:async()=>null};
  }};
 }};
 assert.equal(await consumeBrowserTicket(db,'a'.repeat(43),123),false);
});
