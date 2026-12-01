import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash,scryptSync} from 'node:crypto';
import worker from '../cloudflare/worker.js';
test('owner administrator removal requires password, exact confirmation, and an active protected owner',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');sqlite.exec(readFileSync(new URL('../cloudflare/schema.sql',import.meta.url),'utf8'));
 const password='test-only-owner-password',salt='fixture',hash=scryptSync(password,salt,64).toString('hex');
 const add=(id,role,token)=>{sqlite.prepare('INSERT INTO accounts(id,username,record) VALUES(?,?,?)').run(id,id,JSON.stringify({id,username:id,role,enabled:true,approved:true,salt,hash}));sqlite.prepare('INSERT INTO sessions(hash,user_id,expires) VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),id,Date.now()+600000);};
 const ownerToken='a'.repeat(43),adminToken='b'.repeat(43),memberToken='c'.repeat(43);
 add('owner','admin',ownerToken);add('secondary','admin',adminToken);add('member','user',memberToken);
 const db={prepare(sql){const make=(args=[])=>({bind:(...values)=>make(values),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),first:async()=>sqlite.prepare(sql).get(...args)||null,all:async()=>({results:sqlite.prepare(sql).all(...args)})});return make();},async batch(queries){sqlite.exec('BEGIN');try{const results=[];for(const q of queries)results.push(await q.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const env={DB:db,AUTH_ENABLED:'true',CHROMA_OWNER_ID:'owner'};
 const call=(token,path,payload,embedded=false)=>worker.fetch(new Request('https://chroma.test'+path,{method:'POST',headers:{'Content-Type':'application/json',origin:'https://chroma.test',cookie:(embedded?'__Host-chroma_embed':'lightning_session')+'='+token,...(embedded?{'X-Chroma-Embed':'1'}:{})},body:JSON.stringify(payload)}),env);
 const path='/api/admin/owner/remove-admin',payload={id:'secondary',confirm:'secondary',password};
 try{
  assert.equal((await call(adminToken,path,payload)).status,403);
  assert.equal((await call(memberToken,path,payload)).status,403);
  assert.equal((await call(ownerToken,path,payload,true)).status,403);
  assert.equal((await call(adminToken,'/api/admin/accounts/update',{id:'owner',password:'unwanted-change'})).status,403);
  assert.equal((await call(ownerToken,path,{id:'owner',confirm:'owner',password})).status,403);
  assert.equal((await call(ownerToken,path,{...payload,password:'wrong'})).status,403);
  assert.equal((await call(ownerToken,path,{...payload,confirm:'wrong'})).status,400);
  assert.equal((await call(ownerToken,'/api/admin/accounts/delete',{id:'secondary',confirm:'secondary'})).status,403);
  assert.equal((await call(ownerToken,path,payload)).status,200);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM accounts WHERE id='secondary'").get().n,0);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM sessions WHERE user_id='secondary'").get().n,0);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM accounts WHERE json_extract(record,'$.role')='admin'").get().n,1);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM chroma_admin_audit WHERE action='owner.admin.remove'").get().n,1);
 }finally{sqlite.close();}
});
