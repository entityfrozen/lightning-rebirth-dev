import {openInvitePicker} from './member-ui.js';
import {chooseChessMove} from './chess-computer.js';
import {playTetris,playStack} from './arcade-extra.js';
import {playMines} from './arcade-v2.js';
import {playQuad} from './quad.js';
import {Chess} from './assets/games/chess.js';
import {connectMove,connectWinner,slide2048} from './game-rules.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='apps-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
const games=[["chess","Chess","Strategy · 1–2 players","♞"],["2048","2048","Puzzle · Solo","2048"],["connect4","Connect 4","Strategy · 1–2 players","●"],["stack","Stack","Arcade · Solo","▰"],["quad","Quad Chess","Strategy · 4 players","♚"],["mines","Minesweeper","Puzzle · Solo","✳"],["blockfall","Tetris","Arcade · Solo","▦"]];
const glyph={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}};
export function mountApps(stage,{api,initial,onRoom=()=>{}}){
 const root=el('section',null,'apps-shell');stage.append(root);let dispose=()=>{};
 const observer=new MutationObserver(()=>{if(!root.isConnected){dispose();observer.disconnect();}});observer.observe(stage,{childList:true});
 function show(){dispose();onRoom(null);dispose=()=>{};root.replaceChildren();const head=el('header',null,'apps-heading');head.append(el('p','CHROMA ARCADE'),el('h1','Apps'),el('span','A little friendly competition.'));root.append(head);
 const grid=el('div',null,'apps-grid');for(const [id,title,desc,symbol] of games){const card=button('',()=>launch(id,title),'apps-card');card.dataset.game=id;const icon=el('span',symbol,'apps-symbol');if(id==='stack'||id==='blockfall'){icon.textContent='';icon.setAttribute('aria-hidden','true');icon.append(el('i',null,'arcade-card-art'));}card.append(icon,el('strong',title),el('small',desc));grid.append(card);}root.append(grid);}
 function launch(kind,title,roomId=null){dispose();root.replaceChildren();const header=el('header',null,'apps-game-header'),area=el('div',null,'apps-game-area');header.append(button('‹ Apps',show),el('h2',title));root.append(header,area);dispose=kind==='blockfall'?playTetris(area):kind==='mines'?playMines(area):kind==='quad'?playQuad(area,api,{roomId,onRoom}):kind==='2048'?play2048(area):kind==='stack'?playStack(area):playMatch(area,kind,api,{roomId,onRoom});}
 const game=initial&&games.find(g=>g[0]===initial.kind);if(game)launch(game[0],game[1],initial.id);else show();
}
function playMatch(area,kind,api,{roomId,onRoom}={}){
 const toolbar=el('div',null,'apps-toolbar'),status=el('p','','apps-status'),board=el('div',null,kind==='chess'?'apps-chess':'apps-connect'),lobby=el('div',null,'apps-lobby'),code=el('input'),share=el('p','','apps-room-code');code.placeholder='Room code';code.setAttribute('aria-label','Multiplayer room code');code.maxLength=24;
 let room=null,chess=new Chess(),cells=Array(42).fill(0),turn=1,selected=null,busy=false,disposed=false,polling=false,computer=false,aiTimer,pending=null,replay=null,flipped=false;
 const history=el('div',null,'chess-history'),promo=el('div',null,'chess-promotion');
 function reset(){clearTimeout(aiTimer);room=null;chess=new Chess();cells=Array(42).fill(0);turn=1;selected=null;pending=null;replay=null;draw();}
 toolbar.append(button('Local game',()=>{if(!busy&&!room){computer=false;reset();}}),button('Vs computer',()=>{if(!busy&&!room){computer=true;reset();}}));
 const create=button('Create online room',()=>roomAction({action:'create',kind})),join=button('Join room',()=>roomAction({action:'join',kind,id:code.value.trim().toLowerCase()})),ready=button('Ready',()=>roomAction({action:'ready'})),leave=button('Leave lobby',()=>roomAction({action:'leave'})),resign=button('Resign',()=>{if(confirm('Resign this match?'))roomAction({action:'resign'});}),rematch=button('Vote rematch',()=>roomAction({action:'rematch'})),copy=button('Copy room code',()=>{if(room)navigator.clipboard.writeText(room.id).catch(()=>{status.textContent='Select and copy the room code.';});});
 const invite=button('Invite player',()=>openInvitePicker(area,api,{kind,getRoom:()=>room,onRoom:adopt}));invite.classList.add('apps-invite-button');lobby.append(invite,create,code,join,ready,leave,resign,rematch,copy,share);area.append(toolbar,lobby,status,board,promo,history);
 if(kind==='chess'){toolbar.append(button('Flip board',()=>{flipped=!flipped;draw();}),button('Copy PGN',()=>{navigator.clipboard?.writeText(model().pgn()).catch(()=>{status.textContent='Clipboard unavailable.';});}),button('Undo local',()=>{if(room||busy)return;clearTimeout(aiTimer);chess.undo();if(computer&&chess.turn()==='b')chess.undo();selected=null;pending=null;replay=null;draw();}));}
 function adopt(value){if(disposed)return;if(!value){onRoom?.(null);reset();return;}if(value.kind!==kind){status.textContent='This room is for a different game.';return;}onRoom?.({kind:value.kind,id:value.id});const changed=!room||room.version!==value.version;room={...value,host:value.seats[0]?.name,guest:value.seats[1]?.name,player:value.player+1,state:{...value.state,turn:value.state.turn+1}};computer=false;if(changed){selected=null;pending=null;replay=null;draw();}}
 async function roomAction(payload){if(busy||disposed)return;busy=true;clearTimeout(aiTimer);try{const data=await api('/api/rooms/v2',{...(room?{id:room.id,version:room.version}:{}),...payload});if(!disposed)adopt(data.room);}catch(e){status.textContent=e.message;}finally{busy=false;}}
 function model(){if(room){if(kind==='chess'){const game=new Chess();for(const move of room.state.moves)game.move(move);return game;}return room.state.board;}return kind==='chess'?chess:cells;}
 function draw(){
  if(disposed)return;const game=model(),player=room?room.state.turn:kind==='chess'?(game.turn()==='w'?1:2):turn;
  const result=room?room.state.result:kind==='chess'?(game.isCheckmate()?3-player:game.isDraw()?3:0):connectWinner(game);
  const canMove=replay===null&&!pending&&!result&&(!room?(!computer||player===1):room.started&&room.player===player),name=n=>kind==='chess'?(n===1?'White':'Black'):(n===1?'Coral':'Gold');
  status.textContent=result===3?'Draw':result?name(result)+' wins':room&&!room.started?'Waiting for both players to ready up…':name(player)+' to move'+(room?' · You are '+name(room.player):computer&&player===2?' · Computer thinking…':'');
  share.textContent=room?'Room '+room.id+' · '+room.host+' vs '+(room.guest||'waiting for player'):'';copy.hidden=!room;ready.hidden=!room||room.started;ready.textContent=room?.seats[room.player-1]?.ready?'Not ready':'Ready';leave.hidden=!room||room.started;resign.hidden=!room||!room.started||!!result;rematch.hidden=!room||!result;rematch.textContent=room?.seats[room.player-1]?.rematch?'Cancel rematch vote':'Vote rematch';create.disabled=join.disabled=!!room;invite.hidden=!!room&&(room.started||room.seats.length>=2);board.replaceChildren();
  if(kind==='chess'){
   const moves=game.history(),position=replay===null?game:new Chess();if(replay!==null)for(const san of moves.slice(0,replay))position.move(san);
   const last=position.history({verbose:true}).at(-1);history.replaceChildren(el('h3','Move history'));const timeline=el('div',null,'chess-timeline');for(let i=0;i<moves.length;i++){const b=button((i%2===0?Math.floor(i/2)+1+'. ':'')+moves[i],()=>{replay=i+1;selected=null;pending=null;draw();});b.classList.toggle('selected',replay===i+1);timeline.append(b);}history.append(timeline,button('Start position',()=>{replay=0;selected=null;pending=null;draw();}),button('Live position',()=>{replay=null;draw();}));
   promo.replaceChildren();if(pending){promo.append(el('strong','Promote to'));for(const [p,label] of [['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']])promo.append(button(label,()=>{const value={...pending,promotion:p};pending=null;move(value);}));promo.append(button('Cancel',()=>{pending=null;draw();}));}
   let targets=[];if(selected&&canMove)targets=game.moves({square:selected,verbose:true}).map(m=>m.to);
   const reverse=!!(room?.player===2)!==flipped,rows=position.board();
   for(let i=0;i<64;i++){const pos=reverse?63-i:i,r=Math.floor(pos/8),c=pos%8,piece=rows[r][c],square='abcdefgh'[c]+(8-r);
    const cell=button(piece?glyph[piece.color][piece.type]:'',()=>{if(!canMove||busy)return;if(selected&&targets.includes(square)){if(game.get(selected)?.type==='p'&&/[18]$/.test(square)){pending={from:selected,to:square};draw();return;}move({from:selected,to:square,promotion:'q'});return;}selected=piece?.color===game.turn()?square:null;draw();},'apps-square');
    cell.classList.toggle('dark',(r+c)%2===1);cell.classList.toggle('selected',square===selected);cell.classList.toggle('target',targets.includes(square));cell.classList.toggle('last-move',last?.from===square||last?.to===square);cell.classList.toggle('in-check',piece?.type==='k'&&piece.color===position.turn()&&position.isCheck());cell.setAttribute('aria-label',square+(piece?' '+piece.color+' '+piece.type:''));board.append(cell);
   }
  }else game.forEach((p,i)=>{const cell=button('',()=>{if(canMove&&!busy)move({column:i%7});},'apps-disc');cell.dataset.player=p;cell.setAttribute('aria-label','Column '+(i%7+1)+', row '+(Math.floor(i/7)+1));board.append(cell);});
  if(!room&&computer&&!result&&player===2){clearTimeout(aiTimer);aiTimer=setTimeout(()=>{if(disposed||room||!computer)return;if(kind==='chess'){const choice=chooseChessMove(chess);if(choice)chess.move(choice);}else{const choices=[3,2,4,1,5,0,6].filter(c=>connectMove(cells,c,2));const c=choices.find(c=>connectWinner(connectMove(cells,c,2))===2)??choices.find(c=>connectWinner(connectMove(cells,c,1))===1)??choices[0];if(c!==undefined){cells=connectMove(cells,c,2);turn=1;}}draw();},300);}
 }
 async function move(value){
  if(room){const current=room;busy=true;try{const data=await api('/api/rooms/v2',{action:'move',id:current.id,version:current.version,move:value});if(room?.id===current.id)adopt(data.room);}catch(e){status.textContent=e.message;}finally{busy=false;}return;}
  if(kind==='chess'){try{chess.move(value);}catch{return;}}else{const next=connectMove(cells,value.column,turn);if(!next)return;cells=next;turn=3-turn;}selected=null;draw();
 }
 const timer=setInterval(async()=>{if(disposed||!room||busy||polling||document.hidden)return;const current=room.id;polling=true;try{const data=await api('/api/rooms/v2?id='+encodeURIComponent(current));if(room?.id===current&&!busy&&data.room.version>room.version)adopt(data.room);}catch(e){status.textContent=e.message;}finally{polling=false;}},1500);
 draw();if(roomId)api('/api/rooms/v2?id='+encodeURIComponent(roomId)).then(data=>adopt(data.room)).catch(e=>{if(!disposed){status.textContent=e.message;onRoom?.(null);}});return ()=>{disposed=true;clearInterval(timer);clearTimeout(aiTimer);};
}
function play2048(area){
 let cells,score,previous=null,touch;const status=el('p','','apps-status'),board=el('div',null,'apps-2048'),toolbar=el('div',null,'apps-toolbar');
 function spawn(){const empty=cells.map((n,i)=>n?null:i).filter(i=>i!==null);if(empty.length)cells[empty[Math.floor(Math.random()*empty.length)]]=Math.random()<.9?2:4;}
 function reset(){cells=Array(16).fill(0);score=0;previous=null;spawn();spawn();draw();}
 function draw(){status.textContent='Score '+score+(['left','right','up','down'].every(d=>!slide2048(cells,d).changed)?' · Game over':'');board.replaceChildren();cells.forEach(n=>{const tile=el('div',n||'','apps-tile');tile.dataset.value=n;board.append(tile);});}
 function move(dir){const next=slide2048(cells,dir);if(!next.changed)return;previous={cells:cells.slice(),score};cells=next.board;score+=next.score;spawn();draw();}
 toolbar.append(button('New round',reset),button('Undo',()=>{if(previous){cells=previous.cells;score=previous.score;previous=null;draw();}}));area.append(toolbar,status,board,el('p','Arrow keys, WASD or swipe.','apps-hint'));
 const dirs={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',a:'left',d:'right',w:'up',s:'down'};
 const key=e=>{if(!area.isConnected||!dirs[e.key]||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||document.querySelector('#root')?.inert)return;e.preventDefault();move(dirs[e.key]);};window.addEventListener('keydown',key);
 board.addEventListener('pointerdown',e=>{touch=[e.clientX,e.clientY];board.setPointerCapture(e.pointerId);});board.addEventListener('pointerup',e=>{if(!touch)return;const dx=e.clientX-touch[0],dy=e.clientY-touch[1];touch=null;if(Math.max(Math.abs(dx),Math.abs(dy))>18)move(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');});
 reset();return ()=>window.removeEventListener('keydown',key);
}
