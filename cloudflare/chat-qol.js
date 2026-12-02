import {getChannel,mayPost} from './channels.js';
import {isMuted,audit} from './admin.js';

export const emojis=['👍','❤️','😂','🔥','🎉','👀','💀','🤔'];
const moderators=new Set(['admin','moderator','community_manager']);
export function parsePoll(raw){
 if(!raw||!Array.isArray(raw.options)||raw.options.length<2||raw.options.length>10)return null;
 if(!raw.options.every(x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=80))return null;
 const options=raw.options.map(x=>x.trim());
 if(new Set(options.map(x=>x.toLowerCase())).size!==options.length)return null;
 const hours=raw.hours;
 if(![1,4,24,72,168].includes(hours))return null;
 return {options,hours};
}
export async function ensureChatQol(db){
 await db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS chat_details(message_id TEXT PRIMARY KEY REFERENCES chroma_chat(id) ON DELETE CASCADE,reply_to TEXT,edited_at TEXT,pinned_at TEXT,poll_options TEXT,poll_end INTEGER)"),
  db.prepare("CREATE TABLE IF NOT EXISTS chat_votes(message_id TEXT NOT NULL REFERENCES chroma_chat(id) ON DELETE CASCADE,user_id TEXT NOT NULL,choice INTEGER NOT NULL,PRIMARY KEY(message_id,user_id))"),
  db.prepare("CREATE TABLE IF NOT EXISTS chat_reactions(message_id TEXT NOT NULL REFERENCES chroma_chat(id) ON DELETE CASCADE,user_id TEXT NOT NULL,emoji TEXT NOT NULL,PRIMARY KEY(message_id,user_id,emoji))")
 ]);
}
export async function decorateMessages(db,items,userId){
 const byId=new Map(items.map(item=>[item.id,item]));
 for(let i=0;i<items.length;i+=45){
  const ids=items.slice(i,i+45).map(item=>item.id),marks=ids.map(()=>'?').join(',');
  const [details,votes,reactions]=await db.batch([
   db.prepare("SELECT d.*,r.text AS replyText,coalesce(a.username,'Former member') AS replyUsername FROM chat_details d LEFT JOIN chroma_chat r ON r.id=d.reply_to LEFT JOIN accounts a ON a.id=r.user_id WHERE d.message_id IN ("+marks+")").bind(...ids),
   db.prepare("SELECT message_id,choice,count(*) AS count,max(user_id=?) AS mine FROM chat_votes WHERE message_id IN ("+marks+") GROUP BY message_id,choice").bind(userId,...ids),
   db.prepare("SELECT message_id,emoji,count(*) AS count,max(user_id=?) AS mine FROM chat_reactions WHERE message_id IN ("+marks+") GROUP BY message_id,emoji").bind(userId,...ids)
  ]);
  for(const d of details.results){
   const item=byId.get(d.message_id);item.editedAt=d.edited_at;item.pinnedAt=d.pinned_at;
   if(d.reply_to)item.reply={id:d.reply_to,username:d.replyText==null?'Deleted message':d.replyUsername,text:d.replyText?.slice(0,180)||''};
   if(d.poll_options){const options=JSON.parse(d.poll_options);item.poll={endsAt:d.poll_end,closed:d.poll_end<=Date.now(),mine:null,total:0,options:options.map(text=>({text,count:0}))};}
  }
  for(const v of votes.results){const poll=byId.get(v.message_id)?.poll;if(!poll||!poll.options[v.choice])continue;poll.options[v.choice].count=v.count;poll.total+=v.count;if(v.mine)poll.mine=v.choice;}
  for(const r of reactions.results){const item=byId.get(r.message_id);(item.reactions??=[]).push({emoji:r.emoji,count:r.count,mine:!!r.mine});}
 }
 return items;
}
export async function chatAction(db,req,u,input,{reply,fail,limited}){
 if(typeof input.id!=='string'||input.id.length>64)return fail(400,'Invalid message.');
 if(await limited(db,req,'chat-actions:'+u.id,120))return fail(429,'Slow down a little.');
 const item=await db.prepare("SELECT c.*,d.poll_options,d.poll_end FROM chroma_chat c LEFT JOIN chat_details d ON d.message_id=c.id WHERE c.id=?").bind(input.id).first();
 if(!item||!await getChannel(db,item.channel))return fail(404,'Message not found.');
 const own=item.user_id===u.id,staff=moderators.has(u.role),now=Date.now(),room=await getChannel(db,item.channel);
 if(input.action==='pin'){
  if(!staff)return fail(403,'Only community staff can manage pins.');
  await db.prepare("INSERT INTO chat_details(message_id,pinned_at) VALUES(?,?) ON CONFLICT(message_id) DO UPDATE SET pinned_at=excluded.pinned_at").bind(item.id,input.active===true?new Date().toISOString():null).run();
  await audit(db,u.username,input.active===true?'chat.pin':'chat.unpin',item.id);
 }else if(input.action==='edit'){
  if(!own||item.poll_options)return fail(403,'Only your own text messages can be edited.');
  if(isMuted(u)||!mayPost(room,u.role))return fail(403,'You cannot edit messages in this channel.');
  const text=typeof input.text==='string'?input.text.trim():'';
  if(!text||text.length>2000)return fail(400,'Enter 1–2,000 characters.');
  await db.batch([db.prepare("UPDATE chroma_chat SET text=? WHERE id=? AND user_id=?").bind(text,item.id,u.id),db.prepare("INSERT INTO chat_details(message_id,edited_at) VALUES(?,?) ON CONFLICT(message_id) DO UPDATE SET edited_at=excluded.edited_at").bind(item.id,new Date().toISOString())]);
 }else if(input.action==='react'){
  if(isMuted(u))return fail(403,'You are temporarily muted.');
  if(!emojis.includes(input.emoji))return fail(400,'Unsupported reaction.');
  if(input.active===true)await db.prepare("INSERT OR IGNORE INTO chat_reactions(message_id,user_id,emoji) VALUES(?,?,?)").bind(item.id,u.id,input.emoji).run();
  else await db.prepare("DELETE FROM chat_reactions WHERE message_id=? AND user_id=? AND emoji=?").bind(item.id,u.id,input.emoji).run();
 }else if(input.action==='vote'){
  if(isMuted(u))return fail(403,'You are temporarily muted.');
  if(!item.poll_options||item.poll_end<=now)return fail(409,'This poll has ended.');
  if(input.choice===null)await db.prepare("DELETE FROM chat_votes WHERE message_id=? AND user_id=? AND EXISTS(SELECT 1 FROM chat_details WHERE message_id=? AND poll_end>?)").bind(item.id,u.id,item.id,now).run();
  else{
   const options=JSON.parse(item.poll_options);
   if(!Number.isInteger(input.choice)||input.choice<0||input.choice>=options.length)return fail(400,'Invalid poll choice.');
   await db.prepare("INSERT INTO chat_votes(message_id,user_id,choice) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM chat_details WHERE message_id=? AND poll_end>?) ON CONFLICT(message_id,user_id) DO UPDATE SET choice=excluded.choice").bind(item.id,u.id,input.choice,item.id,now).run();
  }
 }else if(input.action==='closePoll'){
  if(!item.poll_options||(!own&&!staff))return fail(403,'Only the poll creator or staff can close it.');
  await db.prepare("UPDATE chat_details SET poll_end=min(poll_end,?) WHERE message_id=?").bind(now,item.id).run();
 }else return fail(400,'Unknown message action.');
 return reply(200,{ok:true});
}
