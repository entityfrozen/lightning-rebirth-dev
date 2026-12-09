import {isMuted} from './admin.js';

// Keep private conversations separate from public channels and their moderation API.
const schema=[
 'CREATE TABLE IF NOT EXISTS c12_profiles (user_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,bio TEXT NOT NULL DEFAULT \'\',accent TEXT NOT NULL DEFAULT \'#8298e8\',banner TEXT NOT NULL DEFAULT \'night\',visibility TEXT NOT NULL DEFAULT \'members\',dm_policy TEXT NOT NULL DEFAULT \'friends\',presence INTEGER NOT NULL DEFAULT 1)',
 'CREATE TABLE IF NOT EXISTS c12_friends (a TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,b TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,requester TEXT NOT NULL,accepted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(a,b))',
 'CREATE TABLE IF NOT EXISTS c12_blocks (owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,target TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,PRIMARY KEY(owner,target))',
 'CREATE TABLE IF NOT EXISTS c12_presence (user_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,seen INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS c12_threads (id TEXT PRIMARY KEY,title TEXT NOT NULL,kind TEXT NOT NULL,pair TEXT UNIQUE,created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS c12_members (thread TEXT NOT NULL REFERENCES c12_threads(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,read_at INTEGER NOT NULL DEFAULT 0,typing_until INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(thread,user_id))',
 'CREATE INDEX IF NOT EXISTS c12_members_user ON c12_members(user_id,thread)',
 'CREATE TABLE IF NOT EXISTS c12_messages (id TEXT PRIMARY KEY,thread TEXT NOT NULL REFERENCES c12_threads(id) ON DELETE CASCADE,sender TEXT REFERENCES accounts(id) ON DELETE SET NULL,text TEXT NOT NULL,created INTEGER NOT NULL,edited INTEGER,reply_to TEXT REFERENCES c12_messages(id) ON DELETE SET NULL)',
 'CREATE INDEX IF NOT EXISTS c12_messages_thread ON c12_messages(thread,created,id)',
 'CREATE TABLE IF NOT EXISTS c12_reactions (message TEXT NOT NULL REFERENCES c12_messages(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,emoji TEXT NOT NULL,PRIMARY KEY(message,user_id,emoji))',
 'CREATE TABLE IF NOT EXISTS c12_reports (id TEXT PRIMARY KEY,reporter TEXT REFERENCES accounts(id) ON DELETE SET NULL,message TEXT NOT NULL,sender TEXT,snapshot TEXT NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL,resolved INTEGER NOT NULL DEFAULT 0)'
];
const defaults={bio:'',accent:'#8298e8',banner:'night',visibility:'members',dm_policy:'friends',presence:1};
const pair=(a,b)=>[a,b].sort();
const reactions=['👍','❤️','😂','🎉','👀'];
const banners=['night','aurora','ember','ocean'];
const enabled="coalesce(json_extract(record,'$.enabled'),1)=1 AND coalesce(json_extract(record,'$.approved'),1)=1 AND coalesce(json_extract(record,'$.reviewStatus'),'')!='rejected' AND (json_extract(record,'$.expiresAt') IS NULL OR json_extract(record,'$.expiresAt')>?)";
export function normalizeProfile(value){
 if(!value||typeof value!=='object')return null;
 if(typeof value.bio!=='string'||value.bio.length>240||!/^#[a-f0-9]{6}$/i.test(value.accent)||!banners.includes(value.banner)||!['members','friends','private'].includes(value.visibility)||!['friends','nobody'].includes(value.dm_policy)||typeof value.presence!=='boolean')return null;
 return {bio:value.bio.trim(),accent:value.accent,banner:value.banner,visibility:value.visibility,dm_policy:value.dm_policy,presence:value.presence?1:0};
}
export async function connectionsRoute(req,env,url,u,{reply,fail,body,limited,id}){
 if(!url.pathname.startsWith('/api/connections/'))return null;
 if(!u)return fail(401,'Sign in required.');
 const db=env.DB,now=Date.now(),path=url.pathname.slice('/api/connections/'.length);
 const sql=(q,...v)=>db.prepare(q).bind(...v);
 await db.batch(schema.map(q=>db.prepare(q)));
 const all=async(q,...v)=>(await sql(q,...v).all()).results;
 const first=(q,...v)=>sql(q,...v).first();
 const target=async name=>typeof name==='string'&&/^[a-zA-Z0-9_]{3,20}$/.test(name)?first('SELECT id,username FROM accounts WHERE username=? COLLATE NOCASE AND '+enabled,name,now):null;
 const profile=async user=>({...defaults,...await first('SELECT bio,accent,banner,visibility,dm_policy,presence FROM c12_profiles WHERE user_id=?',user)});
 const blocked=async(a,b)=>!!await first('SELECT 1 FROM c12_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',a,b,b,a);
 const friend=async(a,b)=>first('SELECT requester,accepted FROM c12_friends WHERE a=? AND b=?',...pair(a,b));
 const membership=(thread)=>first('SELECT 1 FROM c12_members WHERE thread=? AND user_id=?',thread,u.id);
 const staff=['admin','moderator','community_manager'].includes(u.role);
 const threadId=value=>typeof value==='string'&&/^[a-f0-9]{24}$/.test(value);
 const messageAccess=async mid=>threadId(mid)?first('SELECT m.* FROM c12_messages m JOIN c12_members x ON x.thread=m.thread AND x.user_id=? WHERE m.id=?',u.id,mid):null;
 if(req.method==='GET'){
  if(path==='directory'){
   const cursor=url.searchParams.get('after')||'';
   if(cursor&&!/^[a-zA-Z0-9_]{3,20}$/.test(cursor))return fail(400,'Invalid directory cursor.');
   const rows=await all("SELECT a.username, CASE WHEN coalesce(p.presence,1)=1 AND s.seen>? AND (a.id=? OR coalesce(p.visibility,'members')='members' OR (p.visibility='friends' AND EXISTS(SELECT 1 FROM c12_friends f WHERE f.a=min(a.id,?) AND f.b=max(a.id,?) AND f.accepted=1))) THEN 1 ELSE 0 END AS online FROM accounts a LEFT JOIN c12_profiles p ON p.user_id=a.id LEFT JOIN c12_presence s ON s.user_id=a.id WHERE a.username>? COLLATE NOCASE AND "+enabled+" AND NOT EXISTS(SELECT 1 FROM c12_blocks b WHERE (b.owner=? AND b.target=a.id) OR (b.target=? AND b.owner=a.id)) ORDER BY a.username COLLATE NOCASE LIMIT 201",now-90000,u.id,u.id,u.id,cursor,now,u.id,u.id);
   return reply(200,{members:rows.slice(0,200).map(r=>({username:r.username,online:!!r.online})),next:rows.length>200?rows[199].username:null});
  }
  if(path==='profile'){
   const name=url.searchParams.get('name'),person=name?await target(name):{id:u.id,username:u.username};
   if(!person||await blocked(u.id,person.id))return fail(404,'Profile unavailable.');
   const p=await profile(person.id),self=person.id===u.id,relationship=self?null:await friend(u.id,person.id);
   const visible=self||p.visibility==='members'||(p.visibility==='friends'&&relationship?.accepted);
   const seen=visible&&p.presence?await first('SELECT seen FROM c12_presence WHERE user_id=?',person.id):null;
   return reply(200,{username:person.username,self,profile:visible?(self?p:{bio:p.bio,accent:p.accent,banner:p.banner}):null,online:!!seen&&now-seen.seen<90000,relationship:relationship?(relationship.accepted?'friend':relationship.requester===u.id?'outgoing':'incoming'):'none'});
  }
  if(path==='people'){
   const q=(url.searchParams.get('q')||'').trim(),matches=/^[a-zA-Z0-9_]{1,20}$/.test(q)?await all('SELECT username FROM accounts WHERE id<>? AND substr(username,1,?)=? COLLATE NOCASE AND '+enabled+' AND NOT EXISTS(SELECT 1 FROM c12_blocks WHERE (owner=? AND target=accounts.id) OR (target=? AND owner=accounts.id)) ORDER BY username LIMIT 20',u.id,q.length,q,now,u.id,u.id):[];
   const friends=await all('SELECT a.username,f.accepted,CASE WHEN f.requester=? THEN 1 ELSE 0 END AS outgoing,CASE WHEN coalesce(p.presence,1)=1 AND s.seen>? THEN 1 ELSE 0 END AS online FROM c12_friends f JOIN accounts a ON a.id=CASE WHEN f.a=? THEN f.b ELSE f.a END LEFT JOIN c12_profiles p ON p.user_id=a.id LEFT JOIN c12_presence s ON s.user_id=a.id WHERE (f.a=? OR f.b=?) ORDER BY a.username LIMIT 200',u.id,now-90000,u.id,u.id,u.id);
   const blocks=await all('SELECT a.username FROM c12_blocks b JOIN accounts a ON a.id=b.target WHERE b.owner=? ORDER BY a.username LIMIT 200',u.id);
   return reply(200,{matches,friends,blocks});
  }
  if(path==='summary'){const unread=await first('SELECT count(*) AS n FROM c12_messages m JOIN c12_members x ON x.thread=m.thread AND x.user_id=? WHERE m.sender<>? AND m.created>x.read_at AND NOT EXISTS(SELECT 1 FROM c12_blocks b WHERE (b.owner=? AND b.target=m.sender) OR (b.target=? AND b.owner=m.sender))',u.id,u.id,u.id,u.id);const requests=await first('SELECT count(*) AS n FROM c12_friends WHERE (a=? OR b=?) AND requester<>? AND accepted=0',u.id,u.id,u.id);return reply(200,{unread:unread.n,requests:requests.n});}
  if(path==='threads'){
   const threads=await all("SELECT t.id,t.title,t.kind,coalesce((SELECT max(created) FROM c12_messages WHERE thread=t.id),t.created) AS updated,(SELECT count(*) FROM c12_messages m WHERE m.thread=t.id AND m.sender<>? AND m.created>x.read_at) AS unread FROM c12_threads t JOIN c12_members x ON x.thread=t.id AND x.user_id=? ORDER BY updated DESC LIMIT 100",u.id,u.id);
   const members=await all('SELECT x.thread,a.username FROM c12_members x JOIN accounts a ON a.id=x.user_id JOIN c12_members own ON own.thread=x.thread AND own.user_id=? ORDER BY a.username',u.id);for(const t of threads)t.members=members.filter(x=>x.thread===t.id).map(x=>x.username);
   return reply(200,{threads});
  }
  if(path==='messages'){
   const thread=url.searchParams.get('thread');if(!threadId(thread)||!await membership(thread))return fail(404,'Conversation not found.');
   const before=Number(url.searchParams.get('before')||now+1);if(!Number.isSafeInteger(before)||before<0)return fail(400,'Invalid cursor.');
   const messages=await all("SELECT m.id,m.text,m.created,m.edited,m.reply_to AS replyTo,coalesce(a.username,'Former member') AS username,CASE WHEN m.sender=? THEN 1 ELSE 0 END AS mine FROM c12_messages m LEFT JOIN accounts a ON a.id=m.sender WHERE m.thread=? AND m.created<? AND NOT EXISTS(SELECT 1 FROM c12_blocks b WHERE (b.owner=? AND b.target=m.sender) OR (b.target=? AND b.owner=m.sender)) ORDER BY m.created DESC,m.id DESC LIMIT 90",u.id,thread,before,u.id,u.id);
   if(messages.length){
    const rows=await all('SELECT message,emoji,count(*) AS count,max(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS mine FROM c12_reactions WHERE message IN ('+messages.map(()=>'?').join(',')+') GROUP BY message,emoji',u.id,...messages.map(m=>m.id));
    for(const m of messages)m.reactions=rows.filter(r=>r.message===m.id);
   }
   const typing=await all('SELECT a.username FROM c12_members x JOIN accounts a ON a.id=x.user_id WHERE x.thread=? AND x.user_id<>? AND x.typing_until>? AND NOT EXISTS(SELECT 1 FROM c12_blocks b WHERE (b.owner=? AND b.target=x.user_id) OR (b.target=? AND b.owner=x.user_id))',thread,u.id,now,u.id,u.id);
   return reply(200,{messages:messages.reverse(),typing:typing.map(x=>x.username)});
  }
  if(path==='reports'){if(!staff)return fail(403,'Staff only.');return reply(200,{reports:await all('SELECT r.id,r.snapshot,r.reason,r.created,r.resolved,coalesce(a.username,\'Former member\') AS username FROM c12_reports r LEFT JOIN accounts a ON a.id=r.sender WHERE r.resolved=0 ORDER BY r.created DESC LIMIT 100')});}
  return fail(404,'Unknown connection endpoint.');
 }
 if(req.method!=='POST')return fail(405,'Method not allowed.');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin.');
 if(await limited(db,req,'connections:'+u.id,120))return fail(429,'Too many actions.');
 let input;try{input=await body(req,8000);}catch(e){return fail(400,e.message);}
 if(!input||typeof input!=='object')return fail(400,'Invalid input.');
 if(path==='presence'){await sql('INSERT INTO c12_presence(user_id,seen) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET seen=excluded.seen',u.id,now).run();return reply(200,{ok:true});}
 if(path==='profile'){
  const p=normalizeProfile(input);if(!p)return fail(400,'Invalid profile settings.');
  await sql('INSERT INTO c12_profiles(user_id,bio,accent,banner,visibility,dm_policy,presence) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio,accent=excluded.accent,banner=excluded.banner,visibility=excluded.visibility,dm_policy=excluded.dm_policy,presence=excluded.presence',u.id,p.bio,p.accent,p.banner,p.visibility,p.dm_policy,p.presence).run();
  return reply(200,{ok:true});
 }
 if(path==='friend'||path==='block'){
  const person=await target(input.username);if(!person||person.id===u.id)return fail(404,'Member not found.');
  const [a,b]=pair(u.id,person.id);
  if(path==='block'){
   if(input.action==='remove')await sql('DELETE FROM c12_blocks WHERE owner=? AND target=?',u.id,person.id).run();
   else if(input.action==='add')await db.batch([sql('INSERT OR IGNORE INTO c12_blocks(owner,target) VALUES(?,?)',u.id,person.id),sql('DELETE FROM c12_friends WHERE a=? AND b=?',a,b)]);
   else return fail(400,'Unknown action.');
  }else{
   if(await blocked(u.id,person.id))return fail(403,'Member unavailable.');
   if(input.action==='request'){
    if(isMuted(u))return fail(403,'You are temporarily muted.');
    await sql('INSERT OR IGNORE INTO c12_friends(a,b,requester) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM c12_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?))',a,b,u.id,u.id,person.id,person.id,u.id).run();
   }else if(input.action==='accept')await sql('UPDATE c12_friends SET accepted=1 WHERE a=? AND b=? AND requester<>?',a,b,u.id).run();
   else if(input.action==='remove')await sql('DELETE FROM c12_friends WHERE a=? AND b=?',a,b).run();
   else return fail(400,'Unknown action.');
  }
  return reply(200,{ok:true});
 }
 if(path==='game-invite'){
  if(isMuted(u))return fail(403,'You are temporarily muted.');
  const person=await target(input.username);
  if(!person||person.id===u.id||await blocked(u.id,person.id))return fail(404,'Member unavailable.');
  if(!threadId(input.roomId)||!['chess','connect4','quad'].includes(input.kind))return fail(400,'Invalid game room.');
  await db.prepare('CREATE TABLE IF NOT EXISTS chroma_rooms_v2(id TEXT PRIMARY KEY,kind TEXT NOT NULL,owner TEXT NOT NULL,seats TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL)').run();
  const room=await first('SELECT kind,seats FROM chroma_rooms_v2 WHERE id=? AND updated>?',input.roomId,now-86400000);
  if(!room||room.kind!==input.kind)return fail(404,'Game room not found or expired.');
  const seats=JSON.parse(room.seats);
  if(!seats.some(s=>s.id===u.id))return fail(403,'Join the room before inviting members.');
  if(seats.some(s=>s.id===person.id))return fail(409,'That member is already in the room.');
  if(seats.length>=(room.kind==='quad'?4:2))return fail(409,'Room is full.');
  const text='Chroma game invite: '+room.kind+' '+input.roomId;
  const key=pair(u.id,person.id).join(':');
  let thread=(await first('SELECT id FROM c12_threads WHERE pair=?',key))?.id;
  if(thread&&await first('SELECT 1 FROM c12_messages WHERE thread=? AND sender=? AND text=?',thread,u.id,text))return reply(200,{thread});
  const recent=await first("SELECT count(*) AS n FROM c12_messages WHERE sender=? AND created>? AND text LIKE 'Chroma game invite: %'",u.id,now-600000);
  if(recent.n>=20)return fail(429,'Too many game invitations. Try again later.');
  if(!thread){
   const count=await first('SELECT count(*) AS n FROM c12_members WHERE user_id=?',u.id);
   if(count.n>=100)return fail(429,'Conversation limit reached.');
   thread=id();
   try{
    await db.batch([sql('INSERT INTO c12_threads(id,title,kind,pair,created) VALUES(?,?,?,?,?)',thread,'','direct',key,now),... [u.id,person.id].map(user=>sql('INSERT INTO c12_members(thread,user_id,read_at) VALUES(?,?,?)',thread,user,now))]);
   }catch(e){const existing=await first('SELECT id FROM c12_threads WHERE pair=?',key);if(!existing)throw e;thread=existing.id;}
  }
  // Only a validated room invitation is allowed without friendship. Ordinary DMs keep their original checks.
  const inserted=await sql("INSERT INTO c12_messages(id,thread,sender,text,created) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM c12_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)) AND EXISTS(SELECT 1 FROM chroma_rooms_v2 r WHERE r.id=? AND r.kind=? AND r.updated>? AND json_array_length(r.seats)<? AND EXISTS(SELECT 1 FROM json_each(r.seats) s WHERE json_extract(s.value,'$.id')=?) AND NOT EXISTS(SELECT 1 FROM json_each(r.seats) s WHERE json_extract(s.value,'$.id')=?)) AND NOT EXISTS(SELECT 1 FROM c12_messages WHERE thread=? AND sender=? AND text=?)",id(),thread,u.id,text,now,u.id,person.id,person.id,u.id,input.roomId,room.kind,now-86400000,room.kind==='quad'?4:2,u.id,person.id,thread,u.id,text).run();
  if(!inserted.meta.changes){
   if(await blocked(u.id,person.id))return fail(403,'Member unavailable.');
   if(await first('SELECT 1 FROM c12_messages WHERE thread=? AND sender=? AND text=?',thread,u.id,text))return reply(200,{thread});
   return fail(409,'Game room changed. Try again.');
  }
  return reply(201,{thread});
 }
 if(path==='threads'){
  if(isMuted(u))return fail(403,'You are temporarily muted.');
  const names=Array.isArray(input.members)?input.members:[],unique=[...new Set(names.map(n=>typeof n==='string'?n.toLowerCase():''))];
  if(unique.length<1||unique.length>7)return fail(400,'Choose one to seven friends.');
  const people=[];
  for(const name of unique){const p=await target(name);if(!p||p.id===u.id||!(await friend(u.id,p.id))?.accepted||await blocked(u.id,p.id)||(await profile(p.id)).dm_policy==='nobody')return fail(403,'A selected member is not accepting conversations.');people.push(p);}
  const kind=people.length===1?'direct':'group',key=kind==='direct'?pair(u.id,people[0].id).join(':'):null,title=kind==='group'&&typeof input.title==='string'?input.title.trim().slice(0,60):'';
  if(kind==='direct'){const old=await first('SELECT id FROM c12_threads WHERE pair=?',key);if(old)return reply(200,{thread:old.id});}
  const count=await first('SELECT count(*) AS n FROM c12_members WHERE user_id=?',u.id);if(count.n>=100)return fail(429,'Conversation limit reached.');
  const thread=id();
  // A group is private to the initial members. Membership cannot be broadened by a message.
  try{await db.batch([sql('INSERT INTO c12_threads(id,title,kind,pair,created) VALUES(?,?,?,?,?)',thread,title,kind,key,now),...[u.id,...people.map(p=>p.id)].map(user=>sql('INSERT INTO c12_members(thread,user_id,read_at) VALUES(?,?,?)',thread,user,now))]);}catch(e){if(key){const old=await first('SELECT id FROM c12_threads WHERE pair=?',key);if(old)return reply(200,{thread:old.id});}throw e;}
  return reply(201,{thread});
 }
 if(path==='read'||path==='typing'||path==='leave'||path==='send'){
  const thread=input.thread;if(!threadId(thread)||!await membership(thread))return fail(404,'Conversation not found.');
  if(path==='read'){const at=Number(input.at);if(!Number.isSafeInteger(at)||at<0||at>now)return fail(400,'Invalid read marker.');await sql('UPDATE c12_members SET read_at=max(read_at,?) WHERE thread=? AND user_id=?',at,thread,u.id).run();return reply(200,{ok:true});}
  if(path==='typing'){await sql('UPDATE c12_members SET typing_until=? WHERE thread=? AND user_id=?',isMuted(u)?0:now+5000,thread,u.id).run();return reply(200,{ok:true});}
  if(path==='leave'){const t=await first('SELECT kind FROM c12_threads WHERE id=?',thread);if(t.kind!=='group')return fail(400,'Remove or block the friend to stop direct messages.');await db.batch([sql('DELETE FROM c12_members WHERE thread=? AND user_id=?',thread,u.id),sql('DELETE FROM c12_threads WHERE id=? AND NOT EXISTS(SELECT 1 FROM c12_members WHERE thread=?)',thread,thread)]);return reply(200,{ok:true});}
  if(isMuted(u))return fail(403,'You are temporarily muted.');
  const text=typeof input.text==='string'?input.text.trim():'';
  if(!text||text.length>2000)return fail(400,'Enter a message of 1–2,000 characters.');
  const parent=input.replyTo??null;
  if(parent&&(!threadId(parent)||!await first('SELECT 1 FROM c12_messages WHERE id=? AND thread=?',parent,thread)))return fail(400,'Reply target not found.');
  // Recheck membership, blocks, recipient policy and direct friendship inside the write.
  const result=await sql("INSERT INTO c12_messages(id,thread,sender,text,created,reply_to) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM c12_members WHERE thread=? AND user_id=?) AND NOT EXISTS(SELECT 1 FROM c12_members x LEFT JOIN c12_profiles p ON p.user_id=x.user_id WHERE x.thread=? AND x.user_id<>? AND (p.dm_policy='nobody' OR EXISTS(SELECT 1 FROM c12_blocks b WHERE (b.owner=? AND b.target=x.user_id) OR (b.target=? AND b.owner=x.user_id)) OR (EXISTS(SELECT 1 FROM c12_threads t WHERE t.id=x.thread AND t.kind='direct') AND NOT EXISTS(SELECT 1 FROM c12_friends f WHERE f.a=min(?,x.user_id) AND f.b=max(?,x.user_id) AND f.accepted=1))))",id(),thread,u.id,text,now,parent,thread,u.id,thread,u.id,u.id,u.id,u.id,u.id).run();
  if(!result.meta.changes)return fail(403,'Conversation permissions changed.');
  await sql('UPDATE c12_members SET typing_until=0 WHERE thread=? AND user_id=?',thread,u.id).run();return reply(201,{ok:true});
 }
 if(path==='message'){
  const m=await messageAccess(input.id);if(!m)return fail(404,'Message not found.');
  if(input.action==='report'){
   if(m.sender===u.id)return fail(400,'Choose another member’s message.');
   const reason=typeof input.reason==='string'?input.reason.trim().slice(0,500):'';if(!reason)return fail(400,'Provide a report reason.');
   await sql('INSERT INTO c12_reports(id,reporter,message,sender,snapshot,reason,created) VALUES(?,?,?,?,?,?,?)',id(),u.id,m.id,m.sender,m.text,reason,now).run();return reply(201,{ok:true});
  }
  if(input.action==='react'){
   if(isMuted(u)||!reactions.includes(input.emoji)||m.sender&&await blocked(u.id,m.sender))return fail(403,'Reaction unavailable.');
   if(input.remove)await sql('DELETE FROM c12_reactions WHERE message=? AND user_id=? AND emoji=?',m.id,u.id,input.emoji).run();
   else await sql('INSERT OR IGNORE INTO c12_reactions(message,user_id,emoji) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM c12_members WHERE thread=? AND user_id=?)',m.id,u.id,input.emoji,m.thread,u.id).run();
   return reply(200,{ok:true});
  }
  if(m.sender!==u.id)return fail(403,'Only the author can change a message.');
  if(input.action==='delete')await sql('DELETE FROM c12_messages WHERE id=? AND sender=?',m.id,u.id).run();
  else if(input.action==='edit'){if(/^Chroma game invite: (chess|connect4|quad) [a-f0-9]{24}$/.test(m.text))return fail(403,'Game invitations cannot be edited.');const text=typeof input.text==='string'?input.text.trim():'';if(isMuted(u)||!text||text.length>2000)return fail(400,'Invalid message.');const others=await all('SELECT user_id FROM c12_members WHERE thread=? AND user_id<>?',m.thread,u.id);for(const person of others)if(await blocked(u.id,person.user_id))return fail(403,'Conversation permissions changed.');await sql('UPDATE c12_messages SET text=?,edited=? WHERE id=? AND sender=? AND EXISTS(SELECT 1 FROM c12_members WHERE thread=? AND user_id=?)',text,now,m.id,u.id,m.thread,u.id).run();}
  else return fail(400,'Unknown action.');
  return reply(200,{ok:true});
 }
 if(path==='reports'&&staff&&input.action==='resolve'){await sql('UPDATE c12_reports SET resolved=1 WHERE id=?',input.id).run();return reply(200,{ok:true});}
 return fail(404,'Unknown connection endpoint.');
}
