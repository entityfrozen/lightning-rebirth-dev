// Channel IDs are immutable: changing a name never loses messages or drafts.
export const canManageChannels=role=>['admin','community_manager'].includes(role);
const colors=['neutral','violet','ocean','mint','rose','amber'];
const icons=['hash','chat','announce','help','spark','code','game'];
export const channelId=value=>typeof value==='string'&&/^(?:general|announcements|help|off-topic|room-[a-f0-9-]{36})$/.test(value);
export function channelSettings(raw){
 const name=typeof raw?.name==='string'?raw.name.trim():'';
 if(!/^[a-z0-9][a-z0-9-]{0,29}$/.test(name)||name==='inbox')return null;
 return {name,description:String(raw.description||'').trim().slice(0,160),color:colors.includes(raw.color)?raw.color:'neutral',icon:icons.includes(raw.icon)?raw.icon:'hash',staffOnly:raw.staffOnly===true,broadcast:raw.broadcast===true,position:Number.isInteger(raw.position)?Math.max(0,Math.min(999,raw.position)):50};
}
const schema="CREATE TABLE IF NOT EXISTS chroma_channels(id TEXT PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE UNIQUE,description TEXT NOT NULL,color TEXT NOT NULL,icon TEXT NOT NULL,staff_only INTEGER NOT NULL,broadcast INTEGER NOT NULL,position INTEGER NOT NULL,archived INTEGER NOT NULL DEFAULT 0)";
export async function ensureChannels(db){
 await db.prepare(schema).run();
 const defaults=[['general','General conversation','hash',0,0,10],['announcements','Updates from the Chroma team','announce',1,1,20],['help','Questions and support','help',0,0,30],['off-topic','Everything else','hash',0,0,40]];
 const existing=await db.prepare("SELECT count(*) AS n FROM chroma_channels WHERE id IN ('general','announcements','help','off-topic')").first();if(existing?.n===4)return;
 await db.batch(defaults.map(([id,description,icon,staff,broadcast,position])=>db.prepare("INSERT OR IGNORE INTO chroma_channels(id,name,description,color,icon,staff_only,broadcast,position) VALUES(?,?,?,'neutral',?,?,?,?)").bind(id,id,description,icon,staff,broadcast,position)));
}
const selection='id,name,description,color,icon,staff_only AS staffOnly,broadcast,position,archived';
const normalize=row=>({...row,staffOnly:!!row.staffOnly,broadcast:!!row.broadcast,archived:!!row.archived});
export async function listChannels(db,includeArchived=false){
 const {results}=await db.prepare('SELECT '+selection+' FROM chroma_channels'+(includeArchived?'':' WHERE archived=0')+' ORDER BY position,name').all();
 return results.map(normalize);
}
export async function getChannel(db,id){
 if(!channelId(id))return null;
 const row=await db.prepare('SELECT '+selection+' FROM chroma_channels WHERE id=? AND archived=0').bind(id).first();
 return row?normalize(row):null;
}
export function mayPost(room,role){return !!room&&(!room.staffOnly||['admin','community_manager','moderator'].includes(role));}
export async function changeChannel(db,actor,input,{reply,fail,audit}){
 if(!canManageChannels(actor.role))return fail(403,'Only administrators and community managers can manage channels.');
 const action=input.action,id=input.id;
 if(action==='reorder'){
  const ids=input.ids;
  if(!Array.isArray(ids)||ids.length<2||ids.length>32||!ids.every(channelId)||new Set(ids).size!==ids.length)return fail(400,'Invalid channel order.');
  const order=JSON.stringify(ids);
  const result=await db.prepare("UPDATE chroma_channels SET position=(SELECT (CAST(key AS INTEGER)+1)*10 FROM json_each(?) WHERE value=chroma_channels.id) WHERE archived=0 AND (SELECT count(*) FROM chroma_channels WHERE archived=0)=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM chroma_channels c WHERE c.id=j.value AND c.archived=0))").bind(order,ids.length,order).run();
  if(result.meta.changes!==ids.length)return fail(409,'Channels changed. Reopen the editor and try again.');
  await audit(db,actor.username,'channel.reorder',order);
 }else if(action==='archive'||action==='restore'){
  if(!channelId(id)||id==='general'||id==='announcements')return fail(400,'General and announcements cannot be removed.');
  const r=await db.prepare('UPDATE chroma_channels SET archived=? WHERE id=? AND archived<>?').bind(action==='archive'?1:0,id,action==='archive'?1:0).run();
  if(!r.meta.changes)return fail(404,'Channel not found or already changed.');
  await audit(db,actor.username,'channel.'+action,id);
 }else if(action==='create'||action==='update'){
  const value=channelSettings(input);if(!value)return fail(400,'Use a channel name of 1–30 lowercase letters, numbers or hyphens.');
  if(action==='update'&&!channelId(id))return fail(400,'Invalid channel.');
  const target=action==='create'?'room-'+crypto.randomUUID():id;
  if(target==='announcements'){value.staffOnly=true;value.broadcast=true;}
  if(target==='general'){value.staffOnly=false;value.broadcast=false;}
  const args=[value.name,value.description,value.color,value.icon,value.staffOnly?1:0,value.broadcast?1:0,value.position];
  const result=action==='create'
   ?await db.prepare('INSERT OR IGNORE INTO chroma_channels(id,name,description,color,icon,staff_only,broadcast,position) SELECT ?,?,?,?,?,?,?,(SELECT coalesce(max(position),0)+10 FROM chroma_channels) WHERE (SELECT count(*) FROM chroma_channels)<32').bind(target,...args.slice(0,6)).run()
   :await db.prepare('UPDATE OR IGNORE chroma_channels SET name=?,description=?,color=?,icon=?,staff_only=?,broadcast=?,position=position WHERE id=?').bind(...args.slice(0,6),target).run();
  if(!result.meta.changes)return fail(409,'Channel name is already used, the channel is missing, or the 32-channel limit was reached.');
  await audit(db,actor.username,'channel.'+action,target);
 }else return fail(400,'Unknown channel action.');
 return reply(200,{channels:await listChannels(db,true),canManage:true});
}
