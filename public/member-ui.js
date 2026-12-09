const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='member-action')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
export const multiplayerGames={chess:'Chess',connect4:'Connect 4',quad:'Quad Chess'};
const alphabet='abcdefghijklmnopqrstuvwxyz0123456789_';
const roomPattern=/^[a-f0-9]{24}$/;
export function gameInviteText(kind,id){
 if(!Object.hasOwn(multiplayerGames,kind)||!roomPattern.test(id))throw Error('Invalid game room.');
 return 'Chroma game invite: '+kind+' '+id;
}
export function parseGameInvite(text){
 const match=/^Chroma game invite: (chess|connect4|quad) ([a-f0-9]{24})$/.exec(text);
 return match?{kind:match[1],id:match[2]}:null;
}
export async function sendGameInvite(api,username,room){
 gameInviteText(room.kind,room.id);
 const {thread}=await api('/api/connections/game-invite',{username,kind:room.kind,roomId:room.id});
 return thread;
}
export async function createInvitedRoom(api,kind,username,options={}){
 const {room}=await api('/api/rooms/v2',{action:'create',kind,...options});
 try{await sendGameInvite(api,username,room);return room;}
 catch(e){try{await api('/api/rooms/v2',{action:'leave',id:room.id,version:room.version});}catch{}throw e;}
}
export function inviteCard(invite,mine,api,openGame){
 const card=el('div',null,'game-invite-card'),art=el('span',invite.kind==='connect4'?'●':invite.kind==='quad'?'♛':'♞','game-invite-art');card.dataset.game=invite.kind;
 const copy=el('div',null,'game-invite-copy'),feedback=el('p','','game-invite-feedback');
 copy.append(el('small','GAME INVITATION'),el('strong',multiplayerGames[invite.kind]),el('span',mine?'Invitation sent':'You have been invited to play'));
 const join=button(mine?'Open lobby':'Join game',async()=>{
  join.disabled=true;feedback.textContent='';
  try{const {room}=await api('/api/rooms/v2',{action:'join',kind:invite.kind,id:invite.id});openGame(room);}
  catch(e){feedback.textContent=e.message;join.disabled=false;}
 },'member-action primary');
 const hero=el('div',null,'invite-hero');hero.append(art,copy);card.append(hero,join,feedback);return card;
}
// The current server exposes a prefix search rather than a directory. Walk only
// saturated prefixes, with bounded concurrency and an explicit partial result.
export async function loadMemberDirectory(api,{limit=180,isActive=()=>true}={}){
 try{const records=[];let after='';for(let page=0;page<25&&isActive();page++){const data=await api('/api/connections/directory'+(after?'?after='+encodeURIComponent(after):''));if(!Array.isArray(data.members)||data.members.some(m=>!m||typeof m.username!=='string'))throw Error('Invalid member directory response.');records.push(...data.members);after=data.next;if(!after)return {names:records.map(r=>r.username),records,partial:false};}return {names:records.map(r=>r.username),records,partial:!!after};}catch(error){if(error.status!==404)throw error;}
 const names=new Map(),queue=[...alphabet];let used=0,partial=false;
 while(queue.length&&used<limit&&isActive()){
  const batch=queue.splice(0,Math.min(5,limit-used));used+=batch.length;
  const pages=await Promise.allSettled(batch.map(q=>api('/api/chat/members?q='+encodeURIComponent(q))));
  for(let i=0;i<pages.length;i++){
   if(pages[i].status!=='fulfilled'){partial=true;continue;}
   const members=pages[i].value.members||[];
   for(const name of members)if(typeof name==='string'&&/^[a-z0-9_]{3,20}$/i.test(name))names.set(name.toLowerCase(),name);
   if(members.length>=8&&batch[i].length<20)queue.push(...[...alphabet].map(c=>batch[i]+c));
  }
 }
 return {names:[...names.values()].sort((a,b)=>a.localeCompare(b)),partial:partial||queue.length>0};
}
function dialog(host,title){
 host.querySelector('.member-dialog')?.remove();
 const node=el('dialog',null,'member-dialog'),head=el('header',null,'member-dialog-head'),body=el('div',null,'member-dialog-body'),notice=el('p','','member-notice');
 const close=button('×',()=>node.close(),'member-close');close.setAttribute('aria-label','Close');
 head.append(el('h2',title),close);node.append(head,body,notice);host.append(node);
 node.addEventListener('close',()=>node.remove(),{once:true});node.addEventListener('click',e=>{if(e.target===node){const r=node.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)node.close();}});
 node.show(); // non-modal: Chroma's global privacy cover can obscure it
 node.addEventListener('keydown',e=>{if(e.key==='Escape')node.close();});close.focus();
 return {node,body,notice,close:()=>node.close()};
}
export function memberAvatar(name,online){
 const box=el('span',name.slice(0,2).toUpperCase(),'member-avatar');
 let hash=0;for(const c of name.toLowerCase())hash=(hash*31+c.charCodeAt(0))>>>0;
 box.dataset.tone=String(hash%5);
 const dot=el('i',null,'member-online');dot.dataset.online=String(!!online);dot.title=online?'Online':'Offline or hidden';box.append(dot);
 return box;
}
export function openMemberActions(host,api,user,username,{onMessage,onGame,onChange}={}){
 if(!host.isConnected||username.toLowerCase()===user.username.toLowerCase())return;
 const d=dialog(host,username);d.notice.textContent='Loading member…';
 let busy=false;
 async function run(fn){
  if(busy||!d.node.isConnected)return;busy=true;d.notice.textContent='';
  for(const b of d.body.querySelectorAll('button'))b.disabled=true;
  try{await fn();}catch(e){if(d.node.isConnected)d.notice.textContent=e.message;}
  finally{busy=false;for(const b of d.body.querySelectorAll('button'))b.disabled=false;}
 }
 async function change(action){
  await api('/api/connections/friend',{username,action});await onChange?.();await load();
 }
 async function load(){
  const data=await api('/api/connections/profile?name='+encodeURIComponent(username));
  if(!d.node.isConnected)return;
  const identity=el('div',null,'member-identity');identity.append(memberAvatar(data.username,data.online),el('strong',data.username),el('small',data.relationship==='friend'?'Friend':data.relationship==='incoming'?'Friend request received':data.relationship==='outgoing'?'Friend request sent':'Member'));
  d.body.replaceChildren(identity);d.notice.textContent='';
  if(data.relationship==='friend'){
   d.body.append(button('Message',()=>run(async()=>{const t=await api('/api/connections/threads',{members:[data.username]});d.close();onMessage?.(t.thread);}), 'member-action primary'));
   d.body.append(button('Remove friend',()=>{if(confirm('Remove '+data.username+' from friends?'))run(()=>change('remove'));}));
  }else if(data.relationship==='incoming'){
   d.body.append(button('Accept friend request',()=>run(()=>change('accept')),'member-action primary'),button('Decline',()=>run(()=>change('remove'))));
  }else if(data.relationship==='outgoing'){
   d.body.append(el('p','Friend request pending.','member-notice'),button('Cancel request',()=>run(()=>change('remove'))));
  }else{
   d.body.append(button('Add friend',()=>run(()=>change('request')),'member-action primary'));
  }
   if(onGame){
    const label=el('p','Play together','member-section-label'),choices=el('div',null,'member-game-grid');d.body.append(label,choices);
    for(const [kind,name] of Object.entries(multiplayerGames)){
     const choice=button('',()=>run(async()=>{const room=await createInvitedRoom(api,kind,data.username);d.close();onGame(room);}), 'member-action game-choice');choice.append(el('span',kind==='connect4'?'●':kind==='quad'?'♛':'♞'),el('strong',name),el('small','Invite ›'));choices.append(choice);
    }
   }
  d.body.append(button('Block',()=>{if(confirm('Block '+data.username+'?'))run(async()=>{await api('/api/connections/block',{username:data.username,action:'add'});await onChange?.();d.close();});},'member-action danger'));
 }
 load().catch(e=>{if(d.node.isConnected)d.notice.textContent=e.message;});
}
export function openQuickInvite(host,api,onRoom){const d=dialog(host,'Play together'),grid=el('div',null,'member-game-grid');d.body.append(el('p','Choose a game, then a member to invite.','member-notice'),grid);for(const [kind,name] of Object.entries(multiplayerGames)){const b=button('',()=>{d.close();openInvitePicker(host,api,{kind,getRoom:()=>null,onRoom:room=>{onRoom(room);}});},'member-action game-choice');b.append(el('span',kind==='connect4'?'●':kind==='quad'?'♛':'♞'),el('strong',name));grid.append(b);}}
export function openInvitePicker(host,api,{kind,getRoom,options={},onRoom}){
 const d=dialog(host,'Invite to '+multiplayerGames[kind]),search=el('input'),list=el('div',null,'member-invite-list');
 search.type='search';search.placeholder='Find a member';search.setAttribute('aria-label','Find a member');
 d.body.append(search,list);d.notice.textContent='Loading members…';
 let friends=[],busy=false;
 const sent=new Set();
 function draw(){
  list.replaceChildren();const q=search.value.toLowerCase();
  for(const friend of friends.filter(f=>f.username.toLowerCase().includes(q))){
   const row=el('div',null,'member-invite-row'),name=el('span',friend.username);
   const send=button(sent.has(friend.username)?'Sent':'Invite',async()=>{
    if(busy||sent.has(friend.username))return;busy=true;d.notice.textContent='Sending invitation…';draw();
    try{
     let room=getRoom();
     if(!room){room=await createInvitedRoom(api,kind,friend.username,options);onRoom(room);}
     else await sendGameInvite(api,friend.username,room);
     sent.add(friend.username);d.notice.textContent='Invitation sent to '+friend.username+'.';
    }catch(e){d.notice.textContent=e.message;}finally{busy=false;if(d.node.isConnected)draw();}
   },'member-action primary');send.disabled=busy||sent.has(friend.username);
   row.append(memberAvatar(friend.username,friend.online),name,send);list.append(row);
  }
  if(!list.children.length)list.append(el('p','No matching members.','member-notice'));
 }
 search.oninput=draw;
 Promise.all([loadMemberDirectory(api,{isActive:()=>d.node.isConnected}),api('/api/connections/people'),api('/api/connections/profile')]).then(([directory,data,self])=>{if(!d.node.isConnected)return;const excluded=new Set([self.username,...data.blocks.map(b=>b.username)].map(n=>n.toLowerCase()));const known=new Map(data.friends.map(f=>[f.username.toLowerCase(),f]));friends=[...new Map([...directory.names,...data.friends.map(f=>f.username)].map(n=>[n.toLowerCase(),n])).values()].filter(n=>!excluded.has(n.toLowerCase())).map(username=>({username,online:!!(directory.records?.find(r=>r.username.toLowerCase()===username.toLowerCase())?.online??known.get(username.toLowerCase())?.online)})).sort((a,b)=>Number(b.online)-Number(a.online)||a.username.localeCompare(b.username));d.notice.textContent=directory.partial?'Some members may be missing.':'';draw();}).catch(e=>{if(d.node.isConnected)d.notice.textContent=e.message;});
}
export function mountMembers(host,api,user,actions){
 const aside=el('aside',null,'chat-members'),head=el('header',null,'chat-members-head'),title=el('h3','Members'),count=el('span','…'),refresh=button('↻',()=>load(),'member-refresh');
 refresh.setAttribute('aria-label','Refresh member list');head.append(title,count,refresh);
 const search=el('input');search.type='search';search.placeholder='Find a member';search.setAttribute('aria-label','Find a member');
 const list=el('div',null,'chat-members-list'),status=el('p','Loading members…','member-notice');aside.append(head,search,list,status);host.append(aside);
 let names=[],friends=[],blocks=new Set(),online=new Set(),busy=false,partial=false;
 const draw=()=>{
  if(!aside.isConnected)return;
  list.replaceChildren();const query=search.value.trim().toLowerCase();
  const relation=new Map(friends.map(f=>[f.username.toLowerCase(),f]));
  const visible=names.filter(n=>!blocks.has(n.toLowerCase())&&n.toLowerCase().includes(query));
  count.textContent=String(names.filter(n=>!blocks.has(n.toLowerCase())).length)+(partial?'+':'');
  const groups=[['Online',visible.filter(n=>online.has(n.toLowerCase()))],['Offline / hidden',visible.filter(n=>!online.has(n.toLowerCase()))]];
  for(const [label,items] of groups){if(!items.length)continue;list.append(el('h4',label+' — '+items.length));for(const name of items){
   const self=name.toLowerCase()===user.username.toLowerCase(),f=relation.get(name.toLowerCase()),row=button('',()=>openMemberActions(aside,api,user,name,{...actions,onChange:refreshFriends}),'chat-member-row');
   row.disabled=self;row.append(memberAvatar(name,online.has(name.toLowerCase())),el('span',name),el('small',self?'You':f?.accepted?'Friend':''));list.append(row);
  }}
  if(!visible.length)list.append(el('p',busy?'Loading…':'No matching members.','member-notice'));
 };
 async function refreshFriends(){if(busy)return;await load();}
 async function load(){
  if(busy||!aside.isConnected)return;busy=true;refresh.disabled=true;status.textContent='Loading members…';
  try{const data=await loadMemberDirectory(api,{isActive:()=>aside.isConnected});if(!aside.isConnected)return;names=[...new Map([...data.names,user.username].map(n=>[n.toLowerCase(),n])).values()].sort((a,b)=>a.localeCompare(b));partial=data.partial;online=new Set((data.records||[]).filter(r=>r.online).map(r=>r.username.toLowerCase()));const people=await api('/api/connections/people');friends=people.friends;blocks=new Set(people.blocks.map(b=>b.username.toLowerCase()));if(!data.records)for(const f of friends)if(f.online)online.add(f.username.toLowerCase());status.textContent=partial?'Some members may be missing. Refresh to retry.':'';}
  catch(e){status.textContent=e.message;}finally{busy=false;refresh.disabled=false;draw();}
 }
 search.oninput=draw;load();
 return {aside,refreshFriends,isOnline:name=>online.has(name.toLowerCase())};
}
export async function mountMessagePrivacy(host,api){
 const box=el('section',null,'member-privacy'),notice=el('p','','member-notice');host.append(box);
 try{
  const {profile:p}=await api('/api/connections/profile');if(!box.isConnected)return;
  const heading=el('h3','Messaging & privacy'),policy=el('select'),presence=el('input'),label=el('label','Direct messages');
  for(const [value,name] of [['friends','Friends only'],['nobody','Nobody']]){const o=el('option',name);o.value=value;policy.append(o);}policy.value=p.dm_policy;label.append(policy);
  presence.type='checkbox';presence.checked=!!p.presence;const show=el('label','Show online status');show.append(presence);
  const save=button('Save preferences',async()=>{save.disabled=true;try{await api('/api/connections/profile',{bio:p.bio,accent:p.accent,banner:p.banner,visibility:p.visibility,dm_policy:policy.value,presence:presence.checked});notice.textContent='Saved.';}catch(e){notice.textContent=e.message;}finally{save.disabled=false;}},'member-action primary');
  box.append(heading,label,show,save,notice);
 }catch(e){notice.textContent=e.message;box.append(notice);}
}
