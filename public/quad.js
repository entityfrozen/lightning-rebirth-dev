import {openInvitePicker} from './member-ui.js';
import {colors,valid,startQuad,quadTargets,quadMove,quadResign} from './quad-rules.js';
const glyph={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟︎'};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
function button(text,fn,cls='apps-button'){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;}
function select(label,options){const wrap=el('label',label,'quad-option'),input=el('select');for(const [value,name] of options){const option=el('option',name);option.value=value;input.append(option);}wrap.append(input);return {wrap,input};}
export function playQuad(area,api,{roomId,onRoom}={}){
 let room=null,state=startQuad(),selected=null,disposed=false,busy=false,polling=false,pending=null;
 const shell=el('section',null,'quad-shell'),controls=el('div',null,'quad-controls'),board=el('div',null,'quad-board'),players=el('div',null,'quad-players'),status=el('p','','apps-status'),notice=el('p','','quad-notice'),promotion=el('div',null,'quad-promotion');
 const mode=select('Mode',[['ffa','Free for all'],['teams','2v2 teams']]),rule=select('Eliminated pieces',[['freeze','Freeze'],['remove','Remove']]);
 const code=el('input');code.placeholder='Room code';code.maxLength=24;code.setAttribute('aria-label','Room code');
 const local=button('New local match',()=>{if(busy||room)return;state=startQuad(mode.input.value,rule.input.value);selected=null;pending=null;draw();});
 const create=button('Create room',()=>act({action:'create',kind:'quad',mode:mode.input.value,elimination:rule.input.value}));
 const join=button('Join / reconnect',()=>act({action:'join',kind:'quad',id:code.value.trim().toLowerCase()}));
 const ready=button('Ready',()=>act({action:'ready'}));
 const leave=button('Leave lobby',()=>act({action:'leave'}));
 const resign=button('Resign',()=>{if(!confirm('Resign this player?'))return;if(room)act({action:'resign'});else{state=quadResign(state,state.turn)||state;selected=null;draw();}});
 const copy=button('Copy code',()=>{if(room)navigator.clipboard?.writeText(room.id).catch(()=>{notice.textContent='Select the room code to copy it.';});});
 const rematch=button('Rematch',()=>act({action:'rematch'}));const invite=button('Invite player',()=>openInvitePicker(area,api,{kind:'quad',getRoom:()=>room,options:{mode:mode.input.value,elimination:rule.input.value},onRoom:adopt}));invite.classList.add('apps-invite-button');controls.append(mode.wrap,rule.wrap,local,invite,create,code,join,ready,leave,resign,copy,rematch);
 const boardFrame=el('div',null,'quad-board-frame');boardFrame.append(board);shell.append(el('p','QUAD CHESS / KING CAPTURE','quad-eyebrow'),controls,players,status,boardFrame,promotion,notice,el('p','Capture kings to eliminate players. Opposite colors are allies in teams. Pawns promote on their eighth rank. No check, castling or en passant in this variant.','apps-hint'));area.append(shell);
 const started=()=>!room||(room.seats.length===4&&room.seats.every(s=>s.ready));
 function adopt(value){if(disposed)return;if(value&&value.kind!=='quad'){notice.textContent='This room is not Quad Chess.';return;}if(!value){onRoom?.(null);room=null;state=startQuad(mode.input.value,rule.input.value);selected=null;pending=null;draw();return;}if(!room||room.version!==value.version){selected=null;pending=null;}onRoom?.({kind:value.kind,id:value.id});room=value;state=value.state;code.value=room.id;draw();}
 async function act(payload){
  if(disposed||busy)return;
  if(!room&&!['create','join'].includes(payload.action))return;
  busy=true;notice.textContent='';
  try{const data=await api('/api/rooms/v2',{...(room?{id:room.id,version:room.version}:{}),...payload});adopt(data.room);}
  catch(e){notice.textContent=e.message;}
  finally{busy=false;}
 }
 function send(move){
  selected=null;pending=null;
  if(room){act({action:'move',move});draw();}
  else{state=quadMove(state,move)||state;draw();}
 }
 function draw(){
  if(disposed)return;
  const canMove=started()&&state.winner===null&&(!room||room.player===state.turn);
  const targets=canMove&&selected!==null?quadTargets(state,selected):[];
  mode.input.disabled=rule.input.disabled=local.disabled=create.disabled=join.disabled=!!room;
  invite.hidden=!!room&&(started()||room.seats.length>=4);ready.hidden=!room||started();leave.hidden=!room||started();resign.hidden=!started()||state.winner!==null;copy.hidden=!room;rematch.hidden=!room||state.winner===null;rematch.textContent=room?.seats[room.player]?.rematch?'Cancel rematch vote':'Vote rematch';
  ready.textContent=room?.seats[room.player]?.ready?'Not ready':'Ready';
  players.replaceChildren();
  for(let p=0;p<4;p++){
   const card=el('div',null,'quad-player');card.dataset.color=p;card.classList.toggle('active',state.turn===p&&started()&&state.winner===null);card.classList.toggle('eliminated',!state.alive[p]);
   card.append(el('strong',room?.seats[p]?.name||(!room?colors[p]:'Open seat')),el('small',!state.alive[p]?'Eliminated':room&&!started()?(room.seats[p]?.ready?'Ready':'Waiting'):colors[p]));players.append(card);
  }
  status.textContent=state.winner!==null?(state.winner.length?state.winner.map(p=>colors[p]).join(' & ')+' win':'Draw'):!started()?'Waiting for four ready players · '+room.id:colors[state.turn]+' to move'+(room?' · You are '+colors[room.player]:'');
  board.replaceChildren();
  for(let i=0;i<196;i++){
   const r=Math.floor(i/14),c=i%14;
   if(!valid(r,c)){board.append(el('span',null,'quad-hole'));continue;}
   const piece=state.board[i],cell=button(piece?glyph[piece.t]:'',()=>{
    if(!canMove||busy||pending)return;
    if(targets.includes(i)){
     const move={from:selected,to:i},p=state.board[selected];
     if(p.t==='p'&&[r<=6,c>=7,r>=7,c<=6][p.p]){pending=move;draw();}else send(move);
    }else{selected=piece?.p===state.turn?i:null;draw();}
   },'quad-square');
   cell.classList.toggle('dark',(r+c)%2===1);cell.classList.toggle('selected',selected===i);cell.classList.toggle('target',targets.includes(i));cell.classList.toggle('last',state.last?.includes(i));
   if(piece){cell.dataset.color=piece.p;cell.classList.toggle('frozen',!state.alive[piece.p]);}
   cell.setAttribute('aria-label',String.fromCharCode(97+c)+(14-r)+(piece?' '+colors[piece.p]+' '+piece.t:''));
   if(piece){const image=el('img',null,'quad-piece-image');image.src='/assets/games/tournament/b'+piece.t.toUpperCase()+'.svg';image.alt='';image.draggable=false;cell.replaceChildren(image);}board.append(cell);
  }
  promotion.replaceChildren();
  if(pending){promotion.append(el('span','Promote to:'));for(const [p,name] of [['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']])promotion.append(button(name,()=>send({...pending,promotion:p})));promotion.append(button('Cancel',()=>{pending=null;draw();}));}
 }
 const timer=setInterval(async()=>{
  if(disposed||!room||busy||polling||document.hidden)return;
  const current=room.id;polling=true;
  try{const data=await api('/api/rooms/v2?id='+encodeURIComponent(current));if(!disposed&&!busy&&room?.id===current&&data.room.version>room.version)adopt(data.room);}
  catch(e){notice.textContent=e.message;}
  finally{polling=false;}
 },1500);
 draw();if(roomId)api('/api/rooms/v2?id='+encodeURIComponent(roomId)).then(data=>{adopt(data.room);if(!disposed)api('/api/rooms/v2',{action:'queue-ack',id:roomId}).catch(()=>{});}).catch(e=>{if(!disposed){notice.textContent=e.message;onRoom?.(null);}});return ()=>{disposed=true;clearInterval(timer);};
}
