import test from 'node:test';
import assert from 'node:assert/strict';
import {sealKey,openKey,secureStorage,isMuted,canManage,adminRoute} from '../cloudflare/admin.js';
test('provider keys are authenticated encrypted and bound to provider',()=>{
 const env={CHROMA_CONFIG_KEY:'ab'.repeat(32)};
 assert.equal(secureStorage(env),true);
 const sealed=sealKey('test-key','nvidia',env);
 assert.notEqual(sealed,'test-key');assert.equal(openKey(sealed,'nvidia',env),'test-key');
 assert.throws(()=>openKey(sealed,'tavily',env));assert.throws(()=>sealKey('test-key','nvidia',{}));
});
test('moderation protects admin and self and non-admin staff',()=>{
 const mod={id:'m',role:'moderator'},admin={id:'a',role:'admin'},user={id:'u',role:'user'};
 assert.equal(canManage(mod,user),true);assert.equal(canManage(mod,admin),false);
 assert.equal(canManage(admin,admin),false);assert.equal(canManage(admin,mod),true);
 assert.equal(canManage(user,mod),false);
 assert.equal(isMuted({mutedUntil:200},100),true);assert.equal(isMuted({mutedUntil:100},100),false);
});
test('non-admin cannot access API key management or account deletion',async()=>{
 const fail=(status,error)=>Response.json({error},{status});
 for(const path of ['/api/admin/providers','/api/admin/accounts/delete','/api/admin/audit']){
  const url=new URL('https://example.test'+path);
  const result=await adminRoute(new Request(url),{},url,{id:'u',role:'user'},{fail});
  assert.equal(result.status,403);
 }
});
