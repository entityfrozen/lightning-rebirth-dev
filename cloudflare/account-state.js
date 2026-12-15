import {normalizeAccountPreferences,normalizeCloakerPresets,normalizeWorkspace,normalizeDrafts,initialWorkspace} from '../public/account-state.js';
const table="CREATE TABLE IF NOT EXISTS chroma_account_state (user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,slot TEXT NOT NULL,value TEXT NOT NULL CHECK(json_valid(value)),revision INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,slot))";
export async function ensureState(db){await db.prepare(table).run();}
export async function readSlot(db,userId,slot,fallback){
 const row=await db.prepare('SELECT value,revision FROM chroma_account_state WHERE user_id=? AND slot=?').bind(userId,slot).first();
 return row?{value:JSON.parse(row.value),revision:row.revision}:{value:fallback,revision:null};
}
export async function writeSlot(db,userId,slot,value,revision){
 const json=JSON.stringify(value);
 if(revision===null)return (await db.prepare('INSERT OR IGNORE INTO chroma_account_state(user_id,slot,value) VALUES(?,?,?)').bind(userId,slot,json).run()).meta.changes===1;
 return (await db.prepare('UPDATE chroma_account_state SET value=?,revision=revision+1 WHERE user_id=? AND slot=? AND revision=?').bind(json,userId,slot,revision).run()).meta.changes===1;
}

export const validChatId=value=>value==='ai'||typeof value==='string'&&/^ai:[a-f0-9-]{36}$/.test(value);
export async function readChat(db,userId,chat){
 if(!validChatId(chat))return null;
 const thread=await readSlot(db,userId,chat,[]);
 return chat==='ai'||thread.revision!==null?thread:null;
}
function chatTitle(value){return String(value||'').replace(/\s+/g,' ').trim().slice(0,64)||'New chat';}
export async function chatList(db,userId){
 const {results}=await db.prepare("SELECT slot, json_extract(value,'$[0].content') AS title FROM chroma_account_state WHERE user_id=? AND (slot='ai' OR slot LIKE 'ai:%') ORDER BY rowid DESC LIMIT 30").bind(userId).all();
 const chats=results.filter(r=>validChatId(r.slot)).map(r=>({id:r.slot,title:chatTitle(r.title)}));
 if(!chats.some(c=>c.id==='ai'))chats.push({id:'ai',title:'New chat'});
 return chats;
}
export async function chatView(db,userId,requested){
 const chats=await chatList(db,userId);
 const saved=await readSlot(db,userId,'ai-selection','ai');
 const active=requested??saved.value;
 const selected=chats.some(c=>c.id===active)?active:'ai';
 const thread=await readChat(db,userId,selected);
 return {chat:selected,chats,messages:thread.value,revision:thread.revision};
}
async function selectChat(db,userId,chat){
 await db.prepare('INSERT INTO chroma_account_state(user_id,slot,value) VALUES(?,?,?) ON CONFLICT(user_id,slot) DO UPDATE SET value=excluded.value,revision=revision+1').bind(userId,'ai-selection',JSON.stringify(chat)).run();
}

async function mergeSlot(db,userId,slot,patch,normalize){
 // Retry only compare-and-swap conflicts, preserving changes from another device.
 for(let i=0;i<5;i++){
  const old=await readSlot(db,userId,slot,{});
  const next=normalize({...old.value,...patch});
  if(await writeSlot(db,userId,slot,next,old.revision))return next;
 }
 return null;
}
// Global presets are separate from personal account preferences.
export async function sharedCloaker(db,user,req,{reply,fail,limited},value){
 const writing=req.method==='POST';
 if(writing&&user.role!=='admin')return fail(403,'Only admins can publish shared presets.');
 if(writing&&await limited(db,req,'shared-cloaker:'+user.id,60))return fail(429,'Too many preset changes.');
 if(writing&&(!value||!Array.isArray(value.presets)||!Number.isSafeInteger(value.revision)||value.revision<0))return fail(400,'Invalid shared presets.');
 await db.prepare("CREATE TABLE IF NOT EXISTS chroma_shared_cloaker (id INTEGER PRIMARY KEY CHECK(id=1),value TEXT NOT NULL CHECK(json_valid(value)),revision INTEGER NOT NULL DEFAULT 0)").run();
 if(writing){
  const presets=normalizeCloakerPresets(value.presets);
  if(presets.length!==value.presets.length)return fail(400,'Invalid presets or storage limit reached.');
  const json=JSON.stringify(presets);
  const result=value.revision===0
   ?await db.prepare("INSERT OR IGNORE INTO chroma_shared_cloaker(id,value,revision) VALUES(1,?,1)").bind(json).run()
   :await db.prepare("UPDATE chroma_shared_cloaker SET value=?,revision=revision+1 WHERE id=1 AND revision=?").bind(json,value.revision).run();
  if(!result.meta.changes)return fail(409,'Shared presets changed. Refresh and try again.');
 }
 const row=await db.prepare("SELECT value,revision FROM chroma_shared_cloaker WHERE id=1").first();
 return reply(200,{presets:row?normalizeCloakerPresets(JSON.parse(row.value)):[],revision:row?.revision||0});
}
export async function accountStateRoute(req,env,url,user,{reply,fail,body,limited}){
 const path=url.pathname;
 if(path!=='/api/account/state'&&path!=='/api/account/ai')return null;
 if(!user)return fail(401,'Sign in required');
 const db=env.DB;
 if(req.method==='POST'&&req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 if(path==='/api/account/state'&&req.method==='GET'&&url.searchParams.get('cloaker')==='shared')return sharedCloaker(db,user,req,{reply,fail,limited});
 await ensureState(db);
 if(path==='/api/account/ai'){
  if(req.method==='GET')return reply(200,await chatView(db,user.id));
  if(req.method!=='POST')return fail(405,'Method not allowed');
  let input;try{input=await body(req,1024);}catch(e){return fail(400,e.message);}
  if(await limited(db,req,'ai-chats:'+user.id,120))return fail(429,'Too many chat changes');
  if(input.action==='delete'){
   const chat=input.chat,thread=await readChat(db,user.id,chat);
   if(!thread)return fail(404,'Chat not found');
   if(input.revision!==thread.revision)return fail(409,'Conversation changed on another device. Reopen Prism and try again.');
   if(chat==='ai'){
    if(!await writeSlot(db,user.id,chat,[],thread.revision))return fail(409,'Conversation changed. Try again.');
   }else{
    const result=await db.prepare('DELETE FROM chroma_account_state WHERE user_id=? AND slot=? AND revision=?').bind(user.id,chat,thread.revision).run();
    if(!result.meta.changes)return fail(409,'Conversation changed. Try again.');
   }
   await selectChat(db,user.id,'ai');
   return reply(200,await chatView(db,user.id,'ai'));
  }
  if(input.action==='create'){
   const chat='ai:'+crypto.randomUUID();
   const result=await db.prepare("INSERT INTO chroma_account_state(user_id,slot,value) SELECT ?,?,'[]' WHERE (SELECT count(*) FROM chroma_account_state WHERE user_id=? AND slot LIKE 'ai:%')<29").bind(user.id,chat,user.id).run();
   if(!result.meta.changes)return fail(409,'Your account has reached its 30-chat limit.');
   await selectChat(db,user.id,chat);
   return reply(200,await chatView(db,user.id,chat));
  }
  if(input.action==='select'){
   if(!await readChat(db,user.id,input.chat))return fail(404,'Chat not found');
   await selectChat(db,user.id,input.chat);
   return reply(200,await chatView(db,user.id,input.chat));
  }
  // Legacy clients can only reset the original thread.
  if(input.action!=='reset'||!(input.revision===null||Number.isSafeInteger(input.revision)))return fail(400,'Invalid conversation action');
  if(!await writeSlot(db,user.id,'ai',[],input.revision))return fail(409,'Conversation changed on another device. Reopen Prism and try again.');
  return reply(200,await chatView(db,user.id,'ai'));
 }
 if(req.method==='GET'){
  const [prefs,workspace,drafts]=await Promise.all([readSlot(db,user.id,'preferences',null),readSlot(db,user.id,'workspace',initialWorkspace()),readSlot(db,user.id,'drafts',{})]);
  return reply(200,{preferences:prefs.value===null?null:normalizeAccountPreferences(prefs.value),workspace:normalizeWorkspace(workspace.value),drafts:normalizeDrafts(drafts.value)});
 }
 if(req.method!=='POST')return fail(405,'Method not allowed');
 let input;try{input=await body(req,400000);}catch(e){return fail(400,e.message);}
 if(await limited(db,req,'account-state:'+user.id,600))return fail(429,'Too many sync requests');
 const {slot,value}=input;
 if(slot==='shared-cloaker')return sharedCloaker(db,user,req,{reply,fail,limited},value);
 if(!value||typeof value!=='object'||Array.isArray(value))return fail(400,'Invalid account data');
 if(slot==='preferences'){
  if(input.initialize===true){const old=await readSlot(db,user.id,slot,null);if(old.revision===null)await writeSlot(db,user.id,slot,normalizeAccountPreferences(value),null);const saved=await readSlot(db,user.id,slot,{});return reply(200,{value:normalizeAccountPreferences(saved.value)});}
  const patch={...value};if(!Object.hasOwn(patch,'privacyMode')&&typeof patch.privacy==='boolean')patch.privacyMode=patch.privacy?'on':'off';
  const next=await mergeSlot(db,user.id,slot,patch,normalizeAccountPreferences);
  return next?reply(200,{value:next}):fail(409,'Settings changed; try again');
 }
 if(slot==='drafts'){const next=await mergeSlot(db,user.id,slot,normalizeDrafts(value),normalizeDrafts);return next?reply(200,{value:next}):fail(409,'Draft changed; try again');}
 if(slot==='workspace'){
  const next=normalizeWorkspace(value);
  await db.prepare('INSERT INTO chroma_account_state(user_id,slot,value) VALUES(?,?,?) ON CONFLICT(user_id,slot) DO UPDATE SET value=excluded.value,revision=revision+1').bind(user.id,slot,JSON.stringify(next)).run();
  return reply(200,{value:next});
 }
 return fail(400,'Unknown account data');
}
