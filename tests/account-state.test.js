import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAccountPreferences,normalizeWorkspace,normalizeDrafts} from '../public/account-state.js';
import {accountStateRoute} from '../cloudflare/account-state.js';
test('account state validates preferences and workspace',()=>{
 const p=normalizeAccountPreferences({accent:'mint',engine:'bad',privacy:true});
 assert.equal(p.accent,'mint');assert.equal(p.engine,'interstellar');assert.equal(p.privacy,true);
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

import {DatabaseSync} from 'node:sqlite';
import {ensureState,readSlot,writeSlot} from '../cloudflare/account-state.js';
import {createAccountSync} from '../public/account-sync.js';
test('D1 account data survives independent sessions and prevents cross-account reads',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec("PRAGMA foreign_keys=ON;CREATE TABLE accounts(id TEXT PRIMARY KEY);INSERT INTO accounts VALUES('a'),('b');");
 const db={prepare(sql){const q=sqlite.prepare(sql);const make=(args=[])=>({bind:(...next)=>make(next),run:async()=>({meta:{changes:Number(q.run(...args).changes)}}),first:async()=>q.get(...args)||null});return make();}};
 await ensureState(db);
 const args={reply:(status,value)=>Response.json(value,{status}),fail:(status,error)=>Response.json({error},{status}),body:req=>req.json(),limited:async()=>false};
 const url=new URL('https://chroma.test/api/account/state');
 async function save(user,value){return accountStateRoute(new Request(url,{method:'POST',headers:{origin:url.origin},body:JSON.stringify({slot:'preferences',value})}),{DB:db},url,{id:user},args);}
 async function get(user){return (await accountStateRoute(new Request(url),{DB:db},url,{id:user},args)).json();}
 assert.equal((await save('a',{accent:'mint'})).status,200);assert.equal((await save('a',{privacy:true})).status,200);
 assert.equal((await get('a')).preferences.accent,'mint');assert.equal((await get('a')).preferences.privacy,true);assert.equal((await get('b')).preferences,null);
 assert.equal(await writeSlot(db,'a','ai',[{role:'user',content:'hello'}],null),true);
 assert.equal(await writeSlot(db,'a','ai',[],null),false);
 assert.equal((await readSlot(db,'a','ai',[])).value[0].content,'hello');
 assert.deepEqual((await readSlot(db,'b','ai',[])).value,[]);
 sqlite.exec("DELETE FROM accounts WHERE id='a'");assert.equal((await readSlot(db,'a','ai',[])).revision,null);sqlite.close();
});
test('sync keeps failed writes and retries without dropping newer changes',async()=>{
 let failed=true;const sent=[];const sync=createAccountSync(async(_path,data)=>{if(failed){failed=false;throw Error('offline');}sent.push(data);});
 await assert.rejects(sync.enqueue('preferences',{accent:'mint'},true),/offline/);
 await sync.enqueue('preferences',{privacy:true},true);
 assert.deepEqual(sent,[{slot:'preferences',value:{accent:'mint',privacy:true}}]);
});

import {resolvePrivacy,resolveArtwork} from '../public/privacy.js';
test('privacy defaults can be overridden without changing another account',()=>{
 assert.equal(normalizeAccountPreferences({}).privacyMode,'default');
 assert.equal(normalizeAccountPreferences({privacy:true}).privacyMode,'on');
 assert.equal(normalizeAccountPreferences({privacyMode:'off',privacy:true}).privacy,false);
 assert.equal(resolvePrivacy('default',{enabled:true}),true);
 assert.equal(resolvePrivacy('off',{enabled:true}),false);
 assert.equal(resolvePrivacy('on',{enabled:false}),true);
 const gallery={selected:'a',images:[{id:'a',url:'/a'},{id:'b',url:'/b'}],policy:{shareGallery:false}};
 assert.equal(resolveArtwork(gallery),'/a');
 assert.equal(resolveArtwork({...gallery,selected:null}),null);
 assert.equal(resolveArtwork({...gallery,personal:{url:'/private'}}),'/private');
 assert.equal(resolveArtwork({...gallery,policy:{shareGallery:true}}),'/a');
 assert.equal(Object.hasOwn(normalizeAccountPreferences({privacyArtwork:'builtin'}),'privacyArtwork'),false);
});

import {createPrivacyCover} from '../public/privacy.js';
test('privacy cover never restores a stale startup lock and supports visible user recovery',()=>{
 const node=()=>({hidden:false,inert:false,children:[],listeners:{},append(...nodes){this.children.push(...nodes);},setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn;}});
 const root=node(),doc={hidden:false,focused:false,hasFocus(){return this.focused;},createElement:node,body:node(),addEventListener(){}},win={addEventListener(){}};
 const privacy=createPrivacyCover(root,doc,win),cover=doc.body.children[0];
 privacy.setEnabled(true);assert.equal(root.inert,true);assert.equal(cover.hidden,true);
 privacy.setLocked(false);assert.equal(cover.hidden,false);assert.equal(root.inert,true);
 cover.listeners.click({isTrusted:true});assert.equal(root.inert,false);assert.equal(cover.hidden,true);
 privacy.setLocked(true);cover.listeners.click({isTrusted:true});assert.equal(root.inert,true);
 doc.focused=true;privacy.setLocked(false);assert.equal(root.inert,false);
 doc.hidden=true;privacy.setEnabled(true);cover.listeners.click({isTrusted:true});assert.equal(root.inert,true);
 doc.hidden=false;privacy.setEnabled(false);assert.equal(root.inert,false);
});
