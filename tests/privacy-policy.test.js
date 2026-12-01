import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {privacyPolicyRoute} from '../cloudflare/privacy-policy.js';
test('site privacy policy is explicit, admin-only, and account-readable',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 const db={prepare(sql){const make=(args=[])=>({bind:(...values)=>make(values),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),first:async()=>sqlite.prepare(sql).get(...args)||null});return make();}};
 const admin={id:'admin',username:'Admin',role:'admin'},member={id:'member',username:'Member',role:'user'};
 const args={reply:(status,value)=>Response.json(value,{status}),fail:(status,error)=>Response.json({error},{status}),body:req=>req.json(),limited:async()=>false};
 const call=(u,path,input,origin='https://chroma.test')=>{const url=new URL('https://chroma.test'+path);return privacyPolicyRoute(new Request(url,input?{method:'POST',headers:{origin},body:JSON.stringify(input)}:{}),{DB:db},url,u,args);};
 try{
  assert.equal((await call(null,'/api/privacy/policy')).status,401);
  assert.deepEqual(await (await call(member,'/api/privacy/policy')).json(),{configured:false,enabled:false,shareGallery:false});
  assert.equal((await call(member,'/api/admin/privacy/policy',{enabled:true,shareGallery:false})).status,403);
  assert.equal((await call(admin,'/api/admin/privacy/policy',{enabled:true,shareGallery:false},'https://other.test')).status,403);
  assert.equal((await call(admin,'/api/admin/privacy/policy',{enabled:'on',shareGallery:false})).status,400);
  assert.equal((await call(admin,'/api/admin/privacy/policy',{enabled:true,shareGallery:false})).status,200);
  assert.deepEqual(await (await call(member,'/api/privacy/policy')).json(),{configured:true,enabled:true,shareGallery:false});
  assert.equal((await call(member,'/api/privacy/policy',{enabled:false,shareGallery:true})).status,405);
  assert.deepEqual(await (await call(admin,'/api/admin/privacy/policy',{enabled:false,shareGallery:true})).json(),{configured:true,enabled:false,shareGallery:false});
 }finally{sqlite.close();}
});
