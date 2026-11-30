import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAccountPreferences,normalizeWorkspace,normalizeDrafts} from '../public/account-state.js';
import {accountStateRoute} from '../cloudflare/account-state.js';
test('account state validates preferences and workspace',()=>{
 const p=normalizeAccountPreferences({accent:'mint',engine:'bad',privacy:true});
 assert.equal(p.accent,'mint');assert.equal(p.engine,'scramjet2');assert.equal(p.privacy,true);
 const w=normalizeWorkspace({active:'a',tabs:[{id:'a',scene:'browser',url:'https://example.com/',entries:['https://example.com/','javascript:alert(1)']},{id:'b',scene:'admin'},{id:'c',scene:'browser',url:'https://name:password@example.com/'}]});
 assert.equal(w.active,'a');assert.equal(w.tabs.length,2);assert.deepEqual(w.tabs[1].entries,['https://example.com/']);
 assert.deepEqual(normalizeDrafts({general:'hi',evil:'no',ai:'question'}),{general:'hi',ai:'question'});
});
test('account state endpoints require authentication and same origin for writes',async()=>{
 const fail=(status,error)=>Response.json({error},{status});
 const url=new URL('https://chroma.test/api/account/state');
 assert.equal((await accountStateRoute(new Request(url),{},url,null,{fail})).status,401);
 const req=new Request(url,{method:'POST',headers:{origin:'https://other.test'}});
 assert.equal((await accountStateRoute(req,{},url,{id:'one'},{fail})).status,403);
});
