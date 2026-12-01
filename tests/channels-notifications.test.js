import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {socialRoute} from '../cloudflare/social.js';
import {channelSettings,canManageChannels,mayPost} from '../cloudflare/channels.js';
import {normalizePreferences} from '../public/preferences.js';
import {normalizeDrafts,normalizeWorkspace} from '../public/account-state.js';
function database(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec("PRAGMA foreign_keys=ON;CREATE TABLE accounts(id TEXT PRIMARY KEY,username TEXT,record TEXT);INSERT INTO accounts VALUES('a','Admin','{\"role\":\"admin\"}'),('b','Member','{\"role\":\"user\"}'),('c','Other','{\"role\":\"user\"}');");
 const db={
  prepare(sql){
   const make=(args=[])=>({bind:(...next)=>make(next),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),first:async()=>sqlite.prepare(sql).get(...args)||null,all:async()=>({results:sqlite.prepare(sql).all(...args)}),execute:async()=>/^\s*SELECT\b/i.test(sql)?{results:sqlite.prepare(sql).all(...args)}:{meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}});
   return make();
  },
  async batch(queries){const out=[];sqlite.exec('BEGIN');try{for(const q of queries)out.push(await q.execute());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}
 };
 return {sqlite,db};
}
const admin={id:'a',username:'Admin',role:'admin'},member={id:'b',username:'Member',role:'user'},other={id:'c',username:'Other',role:'user'};
const args={reply:(status,value)=>Response.json(value,{status}),fail:(status,error)=>Response.json({error},{status}),body:req=>req.json(),limited:async()=>false,id:()=>crypto.randomUUID()};
test('channel settings validate names, permissions, and posting policy',()=>{
 assert.equal(channelSettings({name:'inbox'}),null);
 assert.equal(channelSettings({name:'<script>'}),null);
 assert.equal(channelSettings({name:'coding',color:'bad'}).color,'neutral');
 assert.equal(canManageChannels('moderator'),false);
 assert.equal(mayPost({staffOnly:true},'user'),false);
 assert.equal(mayPost({staffOnly:true},'admin'),true);
 assert.equal(normalizePreferences({chatMotion:'off',chatStyle:'timeline',chatNotifications:false}).chatMotion,'off');
});
test('channel CRUD retains messages, protects defaults, and respects staff and unread permissions',async()=>{
 const {sqlite,db}=database();
 const call=(user,path,input)=>{const url=new URL('https://chroma.test'+path);return socialRoute(new Request(url,input?{method:'POST',headers:{origin:url.origin},body:JSON.stringify(input)}:{}),{DB:db},url,user,args);};
 try{
  assert.equal((await call(member,'/api/chat/channels',{action:'create',name:'coding'})).status,403);
  const created=await (await call(admin,'/api/chat/channels',{action:'create',name:'coding',description:'Code together',color:'mint',icon:'code',position:15,staffOnly:true,broadcast:true})).json();
  const channel=created.channels.find(x=>x.name==='coding');assert.ok(channel);assert.equal(channel.color,'mint');
  const ordered=created.channels.filter(r=>!r.archived).map(r=>r.id);assert.equal(ordered.at(-1),channel.id);
  const reversed=[...ordered].reverse();
  assert.equal((await call(member,'/api/chat/channels',{action:'reorder',ids:reversed})).status,403);
  assert.equal((await call(admin,'/api/chat/channels',{action:'reorder',ids:ordered.slice(1)})).status,409);
  assert.equal((await call(admin,'/api/chat/channels',{action:'reorder',ids:[ordered[0],ordered[0]]})).status,400);
  const reordered=await (await call(admin,'/api/chat/channels',{action:'reorder',ids:reversed})).json();assert.deepEqual(reordered.channels.filter(r=>!r.archived).map(r=>r.id),reversed);
  assert.equal((await call(member,'/api/chat',{channel:channel.id,text:'No'})).status,403);
  const post=await (await call(admin,'/api/chat',{channel:channel.id,text:'Hello @Member'})).json();assert.ok(post.id);
  assert.equal((await (await call(member,'/api/inbox')).json()).unread,1);
  assert.equal((await (await call(other,'/api/inbox')).json()).unread,1);
  assert.equal((await (await call(admin,'/api/inbox')).json()).unread,0);
  const feed=await (await call(member,'/api/chat?channel='+channel.id)).json();assert.equal(feed.messages[0].notificationUnread,1);assert.equal(feed.canPost,false);
  assert.equal((await call(member,'/api/inbox/read',{ids:[post.id]})).status,200);
  assert.equal((await (await call(member,'/api/inbox')).json()).unread,0);
  assert.equal((await (await call(other,'/api/inbox')).json()).unread,1);
  assert.equal((await call(admin,'/api/chat/channels',{action:'archive',id:'general'})).status,400);
  assert.equal((await call(admin,'/api/chat/channels',{action:'update',id:channel.id,name:'development',color:'ocean'})).status,200);
  assert.deepEqual((await (await call(member,'/api/chat/channels')).json()).channels.map(r=>r.id),reversed);
  assert.equal((await (await call(member,'/api/chat?channel='+channel.id)).json()).messages[0].text,'Hello @Member');
  assert.equal((await call(admin,'/api/chat/channels',{action:'archive',id:channel.id})).status,200);
  assert.equal((await call(member,'/api/chat?channel='+channel.id)).status,404);
  assert.equal((await call(admin,'/api/chat',{channel:channel.id,text:'No'})).status,400);
  assert.equal((await call(admin,'/api/chat/channels',{action:'restore',id:channel.id})).status,200);
  assert.equal((await (await call(member,'/api/chat?channel='+channel.id)).json()).messages[0].id,post.id);
  assert.equal(normalizeDrafts({[channel.id]:'draft'})[channel.id],'draft');
  assert.equal(normalizeWorkspace({tabs:[{id:'inbox',scene:'inbox',label:'Inbox'}],active:'inbox'}).active,'inbox');
  const mention=await (await call(admin,'/api/chat',{channel:'general',text:'Hey @Member'})).json();assert.ok(mention.id);
  assert.equal((await (await call(member,'/api/inbox')).json()).items.some(x=>x.id===mention.id),true);
  assert.equal((await (await call(other,'/api/inbox')).json()).items.some(x=>x.id===mention.id),false);
 }finally{sqlite.close();}
});
