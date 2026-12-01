import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {personalArtworkRoute,decodePersonalPng,personalArtwork} from '../cloudflare/personal-artwork.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
test('personal PNG storage is authenticated, isolated, replaceable and removable',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec("PRAGMA foreign_keys=ON;CREATE TABLE accounts(id TEXT PRIMARY KEY);INSERT INTO accounts VALUES('a'),('b');");
 const db={prepare(sql){const make=(args=[])=>({bind:(...values)=>make(values),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),first:async()=>sqlite.prepare(sql).get(...args)||null});return make();}};
 const args={reply:(status,value)=>Response.json(value,{status}),fail:(status,error)=>Response.json({error},{status}),body:req=>req.json(),limited:async()=>false};
 const base='/api/privacy/personal';
 const call=(user,path,input,origin='https://chroma.test')=>{const url=new URL('https://chroma.test'+path);return personalArtworkRoute(new Request(url,input?{method:'POST',headers:{origin},body:JSON.stringify(input)}:{}),{DB:db},url,user,args);};
 const a={id:'a',role:'user'},b={id:'b',role:'admin'};
 try{
  assert.equal((await call(null,base)).status,401);
  assert.equal(await personalArtwork(db,'a'),null);
  assert.throws(()=>decodePersonalPng(png.replace('image/png','image/jpeg')));
  assert.throws(()=>decodePersonalPng('data:image/png;base64,AAAA'));
  assert.equal((await call(a,base,{action:'upload',data:png},'https://other.test')).status,403);
  const uploaded=await (await call(a,base,{action:'upload',name:'cover.png',data:png})).json();assert.ok(uploaded.personal.url);
  assert.equal(await personalArtwork(db,'b'),null);
  const img=await call(a,uploaded.personal.url);assert.equal(img.status,200);assert.equal(img.headers.get('Content-Type'),'image/png');assert.equal(img.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()),decodePersonalPng(png));
  assert.equal((await call(b,uploaded.personal.url)).status,404);
  assert.equal((await call(null,uploaded.personal.url)).status,401);
  const replacement=await (await call(a,base,{action:'upload',data:png})).json();assert.notEqual(replacement.personal.url,uploaded.personal.url);
  assert.equal((await call(a,uploaded.personal.url)).status,404);
  assert.deepEqual(await (await call(a,base,{action:'default'})).json(),{personal:null});
  assert.equal((await call(a,replacement.personal.url)).status,404);
  await call(a,base,{action:'upload',data:png});sqlite.exec("DELETE FROM accounts WHERE id='a'");assert.equal(await personalArtwork(db,'a'),null);
 }finally{sqlite.close();}
});
