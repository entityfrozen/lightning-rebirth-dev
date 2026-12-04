import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEmbedOrigin,framePolicy,sessionCookieFor,requestToken,appAsset,manageEmbed,sessionUser} from '../cloudflare/embedding.js';
import {getSession} from '../public/browser.js';
import {allowedHost} from '../public/browser-policy.js';
test('only exact HTTPS embed origins can be added',()=>{
 assert.equal(normalizeEmbedOrigin('https://example.com/'),'https://example.com');
 for(const origin of ['*','https://*.example.com','http://example.com','https://example.com/path','https://user@example.com','https://127.0.0.1','https://example.com?x=1'])assert.equal(normalizeEmbedOrigin(origin),null);
 assert.equal(framePolicy("default-src 'self'; frame-ancestors 'none'; object-src 'none'",['https://example.com']),"default-src 'self'; frame-ancestors https://example.com; object-src 'none'");
 assert.equal(framePolicy("frame-ancestors 'none'",['https://example.com'],{runtime:true}),'frame-ancestors https://chroma-staging.perissological.workers.dev https://chroma-9gn.pages.dev https://technowoglydocs.pages.dev https://example.com');
});
test('embedding uses a separate partitioned cookie while normal sessions remain Lax',()=>{
 assert.match(sessionCookieFor('x',true),/^__Host-chroma_embed=x;.*SameSite=None; Partitioned/);
 assert.match(sessionCookieFor('x'),/SameSite=Lax/);
 const cookies='lightning_session='+'a'.repeat(43)+'; __Host-chroma_embed='+'b'.repeat(43);
 assert.equal(requestToken(new Request('https://example.com',{headers:{cookie:cookies,'X-Chroma-Embed':'1'}})),'b'.repeat(43));
 assert.equal(requestToken(new Request('https://example.com',{headers:{cookie:cookies}})),'a'.repeat(43));
});
test('ordinary Chroma documents omit frame restrictions without changing other CSP directives',async()=>{
 const ASSETS={fetch:async()=>new Response('html',{headers:{'Content-Type':'text/html','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'"}})};
 const res=await appAsset(new Request('https://example.com/'),{ASSETS});
 assert.equal(res.headers.get('X-Frame-Options'),null);assert.equal(res.headers.get('Content-Security-Policy'),"default-src 'self'");
});
test('embedded sessions retain verified roles without elevating members',()=>{
 const cookie='__Host-chroma_embed='+'b'.repeat(43);
 const embedded=new Request('https://example.com',{headers:{cookie,'X-Chroma-Embed':'1'}});
 const native=new Request('https://example.com',{headers:{cookie}});
 for(const role of ['admin','account_manager','community_manager','moderator','support_agent','user']){
  const user={id:'a',role};
  assert.equal(sessionUser(embedded,user).role,role);
  assert.equal(sessionUser(native,user).role,role);
 }
 assert.equal(sessionUser(embedded,null),null);
});
test('embed administration requires administrator role',async()=>{
 const url=new URL('https://example.com/api/admin/embedding'),fail=(status,error)=>Response.json({error},{status});
 assert.equal((await manageEmbed(new Request(url),{},url,{role:'user'},{fail})).status,403);
});
test('browser session allocation refreshes before a ticket is reused excessively',async()=>{
 let requests=0;const api=async()=>({ticket:++requests});
 for(let i=0;i<4;i++)assert.equal((await getSession(api)).ticket,1);
 assert.equal((await getSession(api)).ticket,2);
 assert.equal(allowedHost('yt3.ggpht.com'),true);assert.equal(allowedHost('ggpht.com.evil.example'),false);assert.equal(allowedHost('www.bbc.co.uk'),true);
});

test('embedding strips frame headers even when CSP has no ancestor directive',async()=>{
 const res=await appAsset(new Request('https://example.com/'),{ASSETS:{fetch:async()=>new Response('html',{headers:{'X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'"}})}});
 assert.equal(res.headers.get('X-Frame-Options'),null);
 assert.equal(res.headers.get('Content-Security-Policy'),"default-src 'self'; script-src 'self'");
});

import {isExternalEmbed} from '../public/embed-context.js';
test('same-origin about:blank wrappers retain normal sessions; external ancestors do not',()=>{
 const root={origin:'https://chroma.test',document:{}};root.top=root;root.parent=root;
 const own={origin:root.origin,parent:root,top:root};
 assert.equal(isExternalEmbed(root),false);assert.equal(isExternalEmbed(own),false);
 const external={origin:'https://other.test',document:{}};external.top=external;external.parent=external;
 assert.equal(isExternalEmbed({origin:root.origin,parent:external,top:external}),true);
 const inaccessible={get origin(){throw Error('Cross-origin');}};
 assert.equal(isExternalEmbed({origin:root.origin,parent:inaccessible,top:inaccessible}),true);
});
