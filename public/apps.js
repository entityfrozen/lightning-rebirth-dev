import {openInvitePicker} from './member-ui.js';
import {chessBots,botMove,reviewChessMove,uciMove,warmStockfish,ownerBestMove} from './stockfish-engine.js';
import {mountArmory} from './owner-armory.js';
import {skipBotTurn,rewindBotTurn,weakestLegalMove} from './chess-sandbox.js';
import {playTetris,playStack} from './arcade-extra.js';
import {playMines} from './arcade-v2.js';
import {playQuad} from './quad.js';
import {Chess} from './assets/games/chess.js';
import {connectMove,connectWinner,slide2048} from './game-rules.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='apps-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
const games=[["chess","Chess","Classic · Four-player · Bots","♞"],["2048","2048","Puzzle · Solo","2048"],["connect4","Connect 4","Strategy · 1–2 players","●"],["stack","Stack","Arcade · Solo","▰"],["mines","Minesweeper","Puzzle · Solo","✳"],["blockfall","Tetris","Arcade · Solo","▦"]];
const pieceAsset=(side,type)=>'/assets/games/staunton/'+side+type.toUpperCase()+'.svg';
const timeLabel=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const themes=[['wood','Walnut & maple'],['green','Tournament'],['slate','Slate']];
function chessAppearance(root){
 let value='wood';try{value=localStorage.getItem('chroma.chess.board')||'wood';}catch{}
 if(!themes.some(t=>t[0]===value))value='wood';root.dataset.chessTheme=value;
 const wrap=el('label',null,'chess-appearance'),select=el('select');select.setAttribute('aria-label','Board appearance');
 for(const [id,name] of themes){const option=el('option',name);option.value=id;select.append(option);}
 select.value=value;select.onchange=()=>{root.dataset.chessTheme=select.value;try{localStorage.setItem('chroma.chess.board',select.value);}catch{}};
 wrap.append(el('span','Board'),select);return wrap;
}
const glyph={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}};
export function mountApps(stage,{api,user,initial,onRoom=()=>{}}){
 const root=el('section',null,'apps-shell');stage.append(root);let dispose=()=>{},savedBot=null;
 const observer=new MutationObserver(()=>{if(!root.isConnected){dispose();observer.disconnect();}});observer.observe(stage,{childList:true});
 function show(){dispose();root.classList.remove('chess-wide');onRoom(null);dispose=()=>{};root.replaceChildren();const head=el('header',null,'apps-heading');head.append(el('p','CHROMA ARCADE'),el('h1','Apps+'),el('span','Play solo or challenge someone.'));root.append(head);
 const filters=el('div',null,'apps-library-filters'),search=el('input');search.type='search';search.placeholder='Find a game';search.setAttribute('aria-label','Find a game');let category='all';const grid=el('div',null,'apps-grid');const filterButtons=[];for(const [id,label] of [['all','All games'],['multi','Multiplayer'],['solo','Solo']]){const b=button(label,()=>{category=id;filter();});b.dataset.filter=id;filterButtons.push(b);filters.append(b);}filters.append(search);root.append(filters);for(const [id,title,desc,symbol] of games){const card=button('',()=>id==='chess'?chessHub():launch(id,title),'apps-card');card.dataset.game=id;const icon=el('span',symbol,'apps-symbol');if(id==='stack'||id==='blockfall'){icon.textContent='';icon.setAttribute('aria-hidden','true');icon.append(el('i',null,'arcade-card-art'));}const info=el('div',null,'apps-card-info');info.append(el('strong',title),el('small',desc));card.append(icon,info,el('span','Play ›','apps-card-play'));grid.append(card);}root.append(grid);const empty=el('p','No games match your search.','apps-hint');empty.hidden=true;root.append(empty);function filter(){let count=0;for(const card of grid.children){const multi=['chess','connect4','quad'].includes(card.dataset.game);card.hidden=!(category==='all'||(category==='multi'?multi:!multi))||!card.textContent.toLowerCase().includes(search.value.trim().toLowerCase());if(!card.hidden)count++;}empty.hidden=!!count;for(const b of filterButtons){b.classList.toggle('active',b.dataset.filter===category);b.setAttribute('aria-pressed',String(b.dataset.filter===category));}}search.oninput=filter;filter();}
 function chessHub(){
  dispose();dispose=()=>{};onRoom(null);root.replaceChildren();root.classList.add('chess-wide');
  const header=el('header',null,'chess-studio-header');const brand=el('h2','Chess ');brand.append(el('span','2.0'));header.append(button('‹ Apps',show),brand,chessAppearance(root));root.append(header);
  const layout=el('div',null,'chess-studio'),left=el('div',null,'chess-studio-board'),right=el('section',null,'chess-studio-panel'),top=el('div',null,'studio-player'),bottom=el('div',null,'studio-player'),board=el('div',null,'studio-preview');
  left.append(top,board,bottom);layout.append(left,right);root.append(layout);
  const avatar=()=>el('span','TBD','studio-avatar studio-avatar-placeholder');
  const body=el('div',null,'studio-panel-body');right.append(body);
  let selected=savedBot?.bot||chessBots[0],rating=savedBot?.bot.id==='stockfish'?savedBot.elo:1500,mode='classic',closed=false,queueing=false,pending=false,startedAt=0,timer=null,clock=null,chain=Promise.resolve(),queueMessage='',waiting=0,need=2;
  const modes=[['classic','Classic','2 players'],['quad','Quad Chess','4 players · Free for all'],['teams','Quad Teams','4 players · 2v2']];
  const queueStatus=el('div',null,'studio-queue-status'),queueAction=button('Find match',()=>toggleQueue(),'studio-primary');
  function paintBoard(){
   let game=new Chess();if(savedBot?.bot.id===selected.id){try{for(const san of savedBot.moves)game.move(san);}catch{game=new Chess();}}
   top.replaceChildren(avatar(selected),el('div'));top.lastChild.append(el('strong',selected.name),el('small',(selected.id==='stockfish'?rating:selected.elo).toLocaleString()+' Elo'));top.append(el('span','Untimed','studio-turn-tag'));
   bottom.replaceChildren(avatar(),el('div'));bottom.lastChild.append(el('strong',user?.username||'You'),el('small','White'));bottom.append(el('span','Ready to play','studio-turn-tag'));
   const last=game.history({verbose:true}).at(-1);board.replaceChildren();for(const [r,row] of game.board().entries())for(const [c,piece] of row.entries()){
    const square=el('div',null,'studio-square');square.classList.toggle('dark',(r+c)%2===1);const coord='abcdefgh'[c]+(8-r);square.classList.toggle('last-move',last?.from===coord||last?.to===coord);if(piece){const image=el('img');image.src=pieceAsset(piece.color,piece.type);image.alt='';square.append(image);}if(c===0)square.append(el('small',String(8-r),'rank'));if(r===7)square.append(el('small','abcdefgh'[c],'file'));board.append(square);
   }
  }
  function enqueue(payload){const result=chain.then(()=>api('/api/rooms/v2',payload));chain=result.catch(()=>{});return result;}
  function clearQueue(){clearInterval(timer);timer=null;clearInterval(clock);clock=null;}
  function paintQueue(){
   if(closed)return;
   const elapsed=Math.max(0,Math.floor((Date.now()-startedAt)/1000));
   queueStatus.replaceChildren(el('strong',queueMessage||(queueing?'Searching for players…':'Ready to find a match')),el('span',queueing?Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')+' · '+waiting+' in queue · '+need+' needed':'Unrated · Members only'));
   queueAction.textContent=pending?'Please wait…':queueing?'Cancel search':'Find match';queueAction.disabled=pending;queueAction.classList.toggle('cancel',queueing);
   for(const b of body.querySelectorAll('.studio-mode,.studio-launch'))b.disabled=queueing||pending||(b.dataset.resume==='true'&&(!savedBot||savedBot.bot.id!==selected.id));
  }
  function found(room){
   queueing=false;pending=false;clearQueue();if(closed)return;
   launch(room.kind,room.kind==='quad'?'Quad Chess':'Classic Chess',room.id);
  }
  function accept(data){
   if(closed)return;if(data.status==='matched'&&data.room){found(data.room);return;}
   if(data.status==='waiting'){queueing=true;waiting=data.waiting;need=data.needed;startedAt=data.joined||startedAt;queueMessage='';}
   else{queueing=false;clearQueue();queueMessage='Search ended. You can queue again.';}
   paintQueue();
  }
  async function poll(){
   if(closed||!queueing||pending||document.hidden)return;pending=true;
   try{accept(await enqueue({action:'queue-poll'}));}catch(e){queueMessage=e.message;}finally{pending=false;paintQueue();}
  }
  async function toggleQueue(){
   if(pending||closed)return;
   pending=true;paintQueue();
   try{
    if(queueing){const data=await enqueue({action:'queue-cancel'});accept(data);if(data.status!=='matched')queueMessage='Search canceled.';}
    else{startedAt=Date.now();queueMessage='Joining queue…';accept(await enqueue({action:'queue-start',mode}));if(queueing){clearQueue();timer=setInterval(poll,3000);clock=setInterval(paintQueue,1000);}}
   }catch(e){queueMessage=e.message;}finally{pending=false;paintQueue();}
  }
  function card(title,sub){
   const section=el('section',null,'chess20-card'),head=el('header',null,'chess20-card-head');head.append(el('h3',title));if(sub)head.append(el('small',sub));section.append(head);return section;
  }
  function paint(){
   body.replaceChildren();paintBoard();
   const bots=card('Play Bots','5 opponents'),hero=el('div',null,'studio-bot-profile');hero.append(avatar(selected),el('div'));hero.lastChild.append(el('h3',selected.name),el('p',selected.tag),el('small',(selected.id==='stockfish'?rating:selected.elo).toLocaleString()+' Elo'));
   bots.append(hero);
   const list=el('div',null,'studio-bot-list');
   for(const bot of chessBots){
    const row=button('',()=>{selected=bot;paint();},'studio-bot-row');row.classList.toggle('active',selected.id===bot.id);row.setAttribute('aria-pressed',String(selected.id===bot.id));
    const label=el('div');label.append(el('strong',bot.name),el('small',bot.id==='stockfish'?'Custom rating':bot.elo.toLocaleString()+' Elo'));row.append(avatar(bot),label,el('span','›','studio-row-arrow'));list.append(row);
   }
   bots.append(list);
   if(selected.id==='stockfish'){
    const label=el('label',null,'studio-rating'),input=el('input');input.type='number';input.min='1';input.max='25000';input.step='1';input.required=true;input.value=rating;
    input.oninput=()=>{rating=Number(input.value);if(input.checkValidity()){hero.lastChild.lastChild.textContent=rating.toLocaleString()+' Elo';paintBoard();}};
    label.append(el('span','Target Elo'),input);bots.append(label);
   }
   const footer=el('div',null,'studio-footer');
   const newGame=button('New Game',()=>{if(queueing||pending)return;const elo=selected.id==='stockfish'?rating:selected.elo;if(!Number.isInteger(elo)||elo<1||elo>25000){bots.querySelector('input')?.reportValidity();return;}launch('chess',selected.name+' · '+elo.toLocaleString(),null,{bot:selected,elo});},'studio-primary studio-launch');
   const resume=button('Continue',()=>{if(queueing||pending||!savedBot||savedBot.bot.id!==selected.id)return;launch('chess',savedBot.bot.name+' · '+savedBot.elo.toLocaleString(),null,savedBot);},'studio-secondary studio-launch');
   resume.dataset.resume='true';resume.disabled=!savedBot||savedBot.bot.id!==selected.id;if(!resume.disabled){newGame.className='studio-secondary studio-launch';resume.className='studio-primary studio-launch';}
   footer.append(newGame,resume);bots.append(footer);body.append(bots);
   const queue=card('Matchmaking','Unrated'),modesRow=el('div',null,'chess20-mode-tabs');
   for(const [id,title,desc] of modes){const b=button(title,()=>{mode=id;need=id==='classic'?2:4;paint();},'studio-mode');b.title=desc;b.classList.toggle('active',mode===id);b.setAttribute('aria-pressed',String(mode===id));modesRow.append(b);}
   const queueBody=el('div',null,'chess20-queue-body');queueBody.append(queueStatus,queueAction);queue.append(modesRow,queueBody);body.append(queue);
   const privateCard=card('New Game','Private / local'),privateGrid=el('div',null,'chess20-private-grid');
   for(const [title,desc,icon,run] of [['Classic','Two players','wK',()=>launch('chess','Classic Chess')],['Quad Chess','Four players','bQ',()=>launch('quad','Quad Chess')]]){
    const b=button('',()=>{if(!queueing&&!pending)run();},'chess20-mode-card studio-launch');const image=el('img');image.src='/assets/games/staunton/'+icon+'.svg';image.alt='';b.append(image,el('strong',title),el('small',desc));privateGrid.append(b);
   }
   privateCard.append(privateGrid);body.append(privateCard,el('p','Stockfish 19 Lite. Character ratings are difficulty labels.','studio-footnote'));
   paintQueue();
  }
  dispose=()=>{closed=true;clearQueue();if(queueing||pending)enqueue({action:'queue-cancel'}).catch(()=>{});};
  paint();
 }
 function launch(kind,title,roomId=null,botConfig=null){dispose();root.classList.toggle('chess-wide',kind==='chess'||kind==='quad');root.replaceChildren();const header=el('header',null,'apps-game-header'),area=el('div',null,'apps-game-area');header.append(button(kind==='chess'||kind==='quad'?'‹ Chess':'‹ Apps',kind==='chess'||kind==='quad'?chessHub:show),el('h2',title));if(kind==='chess'||kind==='quad')header.append(chessAppearance(root));root.append(header,area);dispose=kind==='blockfall'?playTetris(area):kind==='mines'?playMines(area):kind==='quad'?playQuad(area,api,{roomId,onRoom}):kind==='2048'?play2048(area):kind==='stack'?playStack(area):playMatch(area,kind,api,{roomId,onRoom,user,botConfig,onSave:config=>{savedBot=config;}});}
 const game=initial&&games.find(g=>g[0]===initial.kind);if(initial?.kind==='quad')launch('quad','Quad Chess',initial.id);else if(game)launch(game[0],game[1],initial.id);else show();
}
function playMatch(area,kind,api,{roomId,onRoom,user,botConfig,onSave}={}){
 const toolbar=el('div',null,'apps-toolbar'),status=el('p','','apps-status'),board=el('div',null,kind==='chess'?'apps-chess':'apps-connect'),lobby=el('div',null,'apps-lobby'),code=el('input'),share=el('p','','apps-room-code');code.placeholder='Room code';code.setAttribute('aria-label','Multiplayer room code');code.maxLength=24;
 let room=null,chess=new Chess(),cells=Array(42).fill(0),turn=1,selected=null,busy=false,disposed=false,polling=false,computer=!!botConfig,aiTimer,pending=null,replay=null,flipped=false;
 let elapsed=Array.isArray(botConfig?.elapsed)?botConfig.elapsed.slice(0,2):[0,0],clockSide=-1,clockStart=0,drag=null,suppressClick=false;
 if(kind==='chess'&&botConfig?.moves){try{for(const san of botConfig.moves)chess.move(san);}catch{chess=new Chess();}}
 const history=el('div',null,'chess-history'),promo=el('div',null,'chess-promotion'),seats=el('div',null,'match-seats'),match=el('div',null,'match-surface'),boardWrap=el('div',null,'match-board-wrap');let lastColumn=null,activeBot=botConfig?.bot||chessBots[4],botElo=botConfig?.elo||1500,botJob=null,reviewJob=null,reviewKey='',lastReview=null,engineError='',localEffect=null,localEvent='',botPaused=false,ownerJob=null,autoPilot=false,autoTimer=null,weakBot=false,boardStyle='normal',effectMap=new Map(),ownerLog=[],armoryDispose=null;const chaosNotice=el('p','','chaos-notice'),ownerPanel=el('details',null,'chess-owner-panel'),ownerBody=el('div',null,'chess-owner-body');ownerPanel.append(el('summary','♛ Owner Panel'),ownerBody);ownerPanel.hidden=true;chaosNotice.hidden=true;match.prepend(chaosNotice);
 function cancelEngine(){clearTimeout(autoTimer);autoTimer=null;ownerJob?.abort();ownerJob=null;botJob?.abort();botJob=null;reviewJob?.abort();reviewJob=null;reviewKey='';lastReview=null;engineError='';}
 function reset(){elapsed=[0,0];clockSide=-1;clockStart=0;localEffect=null;localEvent='';botPaused=false;autoPilot=false;weakBot=false;boardStyle='normal';effectMap.clear();ownerLog=[];cancelEngine();if(kind==='chess'&&computer)warmStockfish();clearTimeout(aiTimer);room=null;chess=new Chess();cells=Array(42).fill(0);turn=1;selected=null;pending=null;replay=null;lastColumn=null;draw();}
 toolbar.append(button('Local game',()=>{if(!busy&&!room){computer=false;reset();}}),button(kind==='chess'?'New bot game':'Vs computer',()=>{if(!busy&&!room){computer=true;reset();}}));
 const create=button('Create online room',()=>roomAction({action:'create',kind})),join=button('Join room',()=>roomAction({action:'join',kind,id:code.value.trim().toLowerCase()})),ready=button('Ready',()=>roomAction({action:'ready'})),leave=button('Leave lobby',()=>roomAction({action:'leave'})),resign=button('Resign',()=>{if(confirm('Resign this match?'))roomAction({action:'resign'});}),rematch=button('Vote rematch',()=>roomAction({action:'rematch'})),copy=button('Copy room code',()=>{if(room)navigator.clipboard.writeText(room.id).catch(()=>{status.textContent='Select and copy the room code.';});});
 const invite=button('Invite player',()=>openInvitePicker(area,api,{kind,getRoom:()=>room,onRoom:adopt}));invite.classList.add('apps-invite-button');const advanced=el('details',null,'match-advanced');advanced.append(el('summary','Room code & more'),create,code,join,copy);lobby.append(invite,ready,leave,resign,rematch,advanced,share);if(kind==='chess'){const frame=el('div',null,'chess20-board-frame');frame.append(board);boardWrap.append(frame,promo);}else boardWrap.append(board,promo);const upperSeat=el('div',null,'studio-match-player'),lowerSeat=el('div',null,'studio-match-player');if(kind==='chess')match.append(upperSeat,boardWrap,lowerSeat,status);else match.append(seats,status,boardWrap);const analysis=el('section',null,'chess-review'),reviewTitle=el('h3','Move review'),reviewContent=el('div',null,'chess-review-content'),reviewButton=button('Analyze move',()=>{reviewKey='';analyze(model(),replay??model().history().length);});analysis.append(reviewTitle,reviewContent,reviewButton);
 if(kind==='chess'){area.classList.add('chess-match-area');const workspace=el('div',null,'chess-workspace'),side=el('aside',null,'chess-match-side');const panelHead=el('header',roomId?'Online chess':botConfig?'Play Bots':'Classic Chess','studio-panel-title'),gameControls=el('div',null,'studio-game-controls');gameControls.append(toolbar,lobby);side.append(panelHead,gameControls,ownerPanel,history,analysis);workspace.append(match,side);area.append(workspace);}else{area.append(toolbar,lobby,match);}
 if(kind==='chess'){toolbar.append(button('Flip board',()=>{flipped=!flipped;draw();}),button('Copy PGN',()=>{navigator.clipboard?.writeText(model().pgn()).catch(()=>{status.textContent='Clipboard unavailable.';});}),button('Undo local',()=>{if(room||busy)return;cancelEngine();clearTimeout(aiTimer);chess.undo();if(computer&&chess.turn()==='b')chess.undo();selected=null;pending=null;replay=null;draw();if(chess.history().length)analyze(chess,chess.history().length);}));}
 function adopt(value){if(disposed)return;if(botJob||reviewJob||ownerJob||autoTimer)cancelEngine();autoPilot=false;botPaused=false;weakBot=false;effectMap.clear();boardStyle='normal';if(!value){onRoom?.(null);reset();return;}if(value.kind!==kind){status.textContent='This room is for a different game.';return;}onRoom?.({kind:value.kind,id:value.id});const changed=!room||room.version!==value.version;room={...value,host:value.seats[0]?.name,guest:value.seats[1]?.name,player:value.player+1,state:{...value.state,turn:value.state.turn+1}};computer=false;if(changed){selected=null;pending=null;replay=null;draw();}}
 async function roomAction(payload){if(busy||disposed)return;busy=true;clearTimeout(aiTimer);try{const data=await api('/api/rooms/v2',{...(room?{id:room.id,version:room.version}:{}),...payload});if(!disposed)adopt(data.room);}catch(e){status.textContent=e.message;}finally{busy=false;}}
 function model(){if(room){if(kind==='chess'){const game=new Chess();for(const move of room.state.moves)game.move(move);return game;}return room.state.board;}return kind==='chess'?chess:cells;}
 let chosenSquare='b1',chosenMove='',size=5;
 const sandbox=()=>kind==='chess'&&!room&&computer&&user?.role==='admin';
 function openArmory(){if(!sandbox()||armoryDispose)return;setClock(-1);cancelEngine();autoPilot=false;const children=[...area.children];for(const child of children)child.hidden=true;armoryDispose=mountArmory(area,{game:chess,bot:activeBot,elo:botElo,onExit:()=>{armoryDispose=null;for(const child of children)child.hidden=false;draw();}});}
 function ownerEvent(text){localEvent=text;ownerLog.unshift(text);ownerLog=ownerLog.slice(0,5);}
 function stopBot(){botJob?.abort();botJob=null;engineError='';}
 function freezeTurn(){if(!sandbox()||!botPaused||chess.turn()!=='b')return false;if(!skipBotTurn(chess))return false;stopBot();ownerEvent(activeBot.name+' lost their turn.');return true;}
 async function magnusMove(){if(!sandbox()||ownerJob||chess.turn()!=='w'||chess.isGameOver()||disposed||pending||replay!==null)return;const job=new AbortController(),fen=chess.fen();ownerJob=job;draw();try{const choice=await ownerBestMove(chess,job.signal);if(disposed||job.signal.aborted||ownerJob!==job||!sandbox()||chess.fen()!==fen)return;ownerJob=null;ownerEvent('Engine played '+choice.san+' for you.');replay=null;await move(choice);}catch(e){if(!job.signal.aborted&&ownerJob===job){ownerJob=null;autoPilot=false;ownerEvent(e.message);draw();}}}
 function scheduleMagnus(){if(!sandbox()||!autoPilot||ownerJob||autoTimer||chess.turn()!=='w'||chess.isGameOver()||replay!==null||pending)return;autoTimer=setTimeout(()=>{autoTimer=null;magnusMove();},250);}
 function drawOwner(game,result){
  const chaos=room?room.state.chaos:{effect:localEffect,event:localEvent};chaosNotice.hidden=!chaos?.event;ownerPanel.hidden=(!room&&!computer)||user?.role!=='admin';
  chaosNotice.textContent=chaos?.event?'Owner action · '+chaos.event:'';
  if(ownerPanel.hidden)return;
  const squares=el('select'),sizeInput=el('input'),moveSelect=el('select'),controls=el('div',null,'chaos-buttons');
  for(const row of game.board())for(const p of row)if(p){const o=el('option',p.square+' · '+glyph[p.color][p.type]);o.value=p.square;squares.append(o);}
  if(![...squares.options].some(o=>o.value===chosenSquare))chosenSquare=squares.options[0]?.value||'';
  squares.value=chosenSquare;squares.onchange=()=>chosenSquare=squares.value;squares.setAttribute('aria-label','Choose piece');
  sizeInput.type='range';sizeInput.min='.5';sizeInput.max='8';sizeInput.step='.5';sizeInput.value=size;sizeInput.setAttribute('aria-label','Piece size');
  const sizeLabel=el('span',size+'×');sizeInput.oninput=()=>{size=Number(sizeInput.value);sizeLabel.textContent=size+'×';};
  const power=(name,value)=>button(name,()=>{
   if(room){roomAction({action:'owner-power',power:value,square:chosenSquare,scale:size});return;}
   if(user?.role!=='admin'||!computer)return;
   if(value==='clear'){effectMap.clear();localEffect=null;boardStyle='normal';}else effectMap.set(chosenSquare,{square:chosenSquare,power:value,scale:size});ownerEvent(value==='clear'?'Board restored.':name+' · '+chosenSquare);replay=null;draw();
  });
  const enabled=(!room||room.started)&&!result;
  for(const [name,value] of [['Resize','size'],['Flip piece','spin'],['Neon glow','glow'],...(!room?[['Earthquake','shake'],['Ghost mode','ghost'],['Disco','disco']]:[]),['Reset effects','clear']]){const b=power(name,value);b.disabled=!enabled;controls.append(b);}
  const legal=game.moves({verbose:true});
  for(const m of legal){const o=el('option',m.san+' · '+m.from+' → '+m.to);o.value=m.from+m.to+(m.promotion||'q');moveSelect.append(o);}
  if(![...moveSelect.options].some(o=>o.value===chosenMove))chosenMove=moveSelect.options[0]?.value||'';
  moveSelect.value=chosenMove;moveSelect.onchange=()=>chosenMove=moveSelect.value;moveSelect.setAttribute('aria-label','Forced legal move');
  const force=button('Force opponent move',()=>{const value={from:chosenMove.slice(0,2),to:chosenMove.slice(2,4),promotion:chosenMove[4]};if(room){roomAction({action:'owner-power',power:'force',move:value});return;}if(user?.role!=='admin'||!computer||chess.turn()!=='b')return;try{const played=chess.move(value);botJob?.abort();botJob=null;engineError='';localEffect=null;effectMap.clear();ownerEvent('Forced '+activeBot.name+' to play '+played.san);selected=null;pending=null;replay=null;draw();const ply=chess.history().length-1;if(ply>0)analyze(chess,ply);}catch(e){status.textContent=e.message;}});force.disabled=!enabled||(room?room.player===room.state.turn:game.turn()!=='b')||!chosenMove;
  const section=(title,subtitle)=>{const panel=el('section',null,'owner-section'),head=el('header');head.append(el('strong',title),el('small',subtitle));panel.append(head);return panel;};
  const powerButton=(title,description,fn,active=false)=>{const b=button('',fn,'owner-power');b.append(el('strong',title),el('small',description));b.classList.toggle('active',active);return b;};
  ownerPanel.classList.toggle('sandbox-console',!room);
  const banner=el('div',null,'owner-banner');banner.append(el('span','♛','owner-crown'),el('div'));banner.lastChild.append(el('strong',room?'Match operator':'Reality override'),el('small',room?'ONLINE · SERVER AUTHORIZED':'LOCAL SANDBOX · ADMIN EXCLUSIVE'));
  ownerBody.replaceChildren();
  if(!room){const editor=button('Piece editor',openArmory,'owner-editor-entry');const icon=el('img');icon.src='/assets/games/armory/cirno.svg';icon.alt='';const label=el('div');label.append(el('strong','Summon pieces'),el('small','Custom pieces, teleport, remove, play'));editor.replaceChildren(icon,label,el('span','›'));ownerBody.append(editor);
   const brain=section('01 / GRANDMASTER','Stockfish plays your side'),grid=el('div',null,'owner-grid');
   const best=powerButton(ownerJob?'Calculating…':'Magnus move','Play the engine’s best move',()=>{replay=null;magnusMove();});best.disabled=!enabled||game.turn()!=='w'||!!ownerJob||!!pending;
   const auto=powerButton(autoPilot?'Autopilot ON':'Autopilot','Let Stockfish play every white turn',()=>{autoPilot=!autoPilot;if(!autoPilot){clearTimeout(autoTimer);autoTimer=null;ownerJob?.abort();ownerJob=null;}replay=null;draw();},autoPilot);auto.disabled=!enabled;
   grid.append(best,auto);brain.append(grid);ownerBody.append(brain);
   const time=section('02 / TIME CONTROL','Make the bot regret existing'),timeGrid=el('div',null,'owner-grid');
   const freeze=powerButton(botPaused?'Time freeze ON':'Time freeze','Skip every bot turn',()=>{botPaused=!botPaused;if(botPaused){stopBot();ownerEvent('Time freeze enabled.');freezeTurn();}else{engineError='';ownerEvent('Time restored.');}replay=null;draw();},botPaused);freeze.disabled=!enabled;
   const nerf=powerButton(weakBot?'Potato mode ON':'Potato mode','Force awful replies, even from Amare',()=>{weakBot=!weakBot;stopBot();ownerEvent(weakBot?'Opponent intelligence deleted.':'Opponent intelligence restored.');draw();},weakBot);nerf.disabled=!enabled;
   const rewind=powerButton('Rewind','Undo to your previous turn',()=>{cancelEngine();autoPilot=false;if(rewindBotTurn(chess)){effectMap.clear();ownerEvent('Rewound the match.');replay=null;selected=null;pending=null;draw();}});rewind.disabled=!game.history().length;
   const skip=powerButton('Skip once','Take another turn immediately',()=>{if(!sandbox()||chess.turn()!=='b')return;if(skipBotTurn(chess)){stopBot();ownerEvent('Opponent turn skipped.');replay=null;draw();}else{ownerEvent('Cannot skip while opponent is in check.');draw();}});skip.disabled=!enabled||game.turn()!=='b'||game.isCheck();
   timeGrid.append(freeze,nerf,rewind,skip);time.append(timeGrid);ownerBody.append(time);
  }
  const visual=section(room?'01 / PIECE EFFECTS':'03 / VISUAL CHAOS','Choose any piece'),rangeRow=el('div',null,'owner-range');rangeRow.append(sizeInput,sizeLabel);visual.append(squares,rangeRow,controls);
  if(!room){const themeGrid=el('div',null,'owner-grid');for(const [value,label] of [['normal','Normal board'],['neon','Neon board'],['void','Void board'],['rainbow','Rainbow board']])themeGrid.append(powerButton(label,'Board skin',()=>{boardStyle=value;draw();},boardStyle===value));visual.append(themeGrid);}
  ownerBody.append(visual);
  const puppet=section(room?'02 / PUPPET MASTER':'04 / PUPPET MASTER','Choose the opponent’s legal reply');puppet.append(moveSelect,force);ownerBody.append(puppet);
  if(!room&&ownerLog.length){const feed=section('ACTIVITY LOG','Latest overrides');for(const event of ownerLog)feed.append(el('p',event,'owner-log-line'));ownerBody.append(feed);}

 }
 function renderReview(){
  reviewContent.replaceChildren();
  if(room&&!room.state.result){reviewButton.disabled=true;reviewContent.append(el('p','Analysis unlocks after the online match.','apps-hint'));return;}
  reviewButton.disabled=!model().history().length||!!reviewJob;
  if(!lastReview){reviewContent.append(el('p',reviewJob?'Stockfish is analyzing…':'Play a move to review its quality.','apps-hint'));return;}
  if(lastReview.error){reviewContent.append(el('p',lastReview.error,'apps-hint'));return;}
  const mark=el('div',null,'chess-review-mark');mark.dataset.tone=lastReview.tone;mark.append(el('span',lastReview.symbol),el('strong',lastReview.name),el('small',lastReview.san));
  const value=lastReview.score.type==='mate'?'Mate '+lastReview.score.raw:(lastReview.score.raw/100).toFixed(2);
  reviewContent.append(mark,el('p','Engine evaluation: '+value+' · Best move: '+lastReview.bestSan,'chess-review-detail'));
 }
 async function analyze(game,ply){
  if(disposed||kind!=='chess'||room&&!room.state.result||!ply)return;
  const moves=game.history({verbose:true}),move=moves[ply-1];if(!move||move.san==='--'||move.san==='-')return;
  const key=move.before+' '+uciMove(move);if(reviewKey===key)return;reviewKey=key;reviewJob?.abort();
  const job=new AbortController();reviewJob=job;lastReview=null;renderReview();
  try{
   const result=await reviewChessMove(move.before,uciMove(move),job.signal);
   if(disposed||job.signal.aborted||reviewJob!==job)return;
   const position=new Chess(move.before);let bestSan=result.best;try{bestSan=position.move({from:result.best.slice(0,2),to:result.best.slice(2,4),promotion:result.best[4]||'q'}).san;}catch{}
   lastReview={...result,san:move.san,bestSan};
  }catch(e){if(!job.signal.aborted)lastReview={error:e.message};}
  finally{if(reviewJob===job){reviewJob=null;if(!disposed)renderReview();}}
 }
 function setClock(next){if(clockSide===next)return;if(clockSide>=0)elapsed[clockSide]+=(performance.now()-clockStart)/1000;clockSide=next;clockStart=performance.now();}
 function updateClocks(){if(disposed)return;for(const clock of match.querySelectorAll('[data-clock]')){const n=Number(clock.dataset.clock);clock.textContent=timeLabel(elapsed[n]+(clockSide===n?(performance.now()-clockStart)/1000:0));}}
 function draw(){
  if(disposed||armoryDispose)return;clearDrag();if(sandbox()&&botPaused&&chess.turn()==='b')freezeTurn();const game=model(),player=room?room.state.turn:kind==='chess'?(game.turn()==='w'?1:2):turn;
  const result=room?room.state.result:kind==='chess'?(game.isCheckmate()?3-player:game.isDraw()?3:0):connectWinner(game);
  if(kind==='chess')setClock(!room&&!roomId&&!result&&replay===null?player-1:-1);
  const canMove=replay===null&&!pending&&!result&&!ownerJob&&(!room?(!computer||player===1):room.started&&room.player===player),name=n=>kind==='chess'?(n===1?'White':'Black'):(n===1?'Coral':'Gold');
  status.textContent=result===3?'Draw':result?name(result)+' wins':room&&!room.started?'Waiting for both players to ready up…':name(player)+' to move'+(room?' · You are '+name(room.player):computer&&player===2?' · '+(kind==='chess'?activeBot.name:'Computer')+' thinking…':'');
  share.textContent=room?'Room '+room.id:'';seats.replaceChildren();for(let n=1;n<=2;n++){const seat=el('div',null,'match-seat');seat.dataset.player=n;seat.classList.toggle('active',!result&&player===n&&(!room||room.started));const dot=el('span',kind==='chess'?(n===1?'♔':'♚'):'●','match-seat-icon'),copy=el('div');copy.append(el('strong',room?.seats[n-1]?.name||(!room?(computer&&n===2?(kind==='chess'?activeBot.name:'Computer'):computer&&n===1?(user?.username||'You'):name(n)):'Open seat')),el('small',room?(room.seats[n-1]?.ready?'Ready':room.seats[n-1]?'Not ready':'Waiting for player'):computer&&n===2&&kind==='chess'?botElo.toLocaleString()+' Elo':name(n)));seat.append(dot,copy);if(kind==='chess'){const placeholder=el('span','TBD','studio-avatar studio-avatar-placeholder');seat.replaceChild(placeholder,dot);const captured=game.history({verbose:true}).filter(m=>m.color===(n===1?'w':'b')&&m.captured);const take=el('div',null,'studio-captures');for(const m of captured){const icon=el('img');icon.src=pieceAsset(n===1?'b':'w',m.captured);icon.alt='';take.append(icon);}copy.append(take);const chip=el('div',null,'studio-clock');if(room){chip.append(el('span',!room.started?'Waiting':result?'Finished':player===n?'To move':'Untimed'));}else{const counter=el('strong',timeLabel(elapsed[n-1]));counter.dataset.clock=n-1;chip.append(el('small','Time used'),counter);}seat.append(chip);const reversed=!!(room?.player===2)!==flipped;(n===(reversed?1:2)?upperSeat:lowerSeat).replaceChildren(seat);}else seats.append(seat);}advanced.hidden=!!room&&room.started;copy.hidden=!room;ready.hidden=!room||room.started;ready.textContent=room?.seats[room.player-1]?.ready?'Not ready':'Ready';leave.hidden=!room||room.started;resign.hidden=!room||!room.started||!!result;rematch.hidden=!room||!result;rematch.textContent=room?.seats[room.player-1]?.rematch?'Cancel rematch vote':'Vote rematch';create.disabled=join.disabled=!!room;invite.hidden=!!room&&(room.started||room.seats.length>=2);board.replaceChildren();
  if(kind==='chess'){
   drawOwner(game,result);renderReview();updateClocks();board.dataset.skin=sandbox()?boardStyle:'normal';if(ownerJob)status.textContent='Stockfish is calculating your move…';else if(sandbox()&&botPaused&&player===1&&!result)status.textContent='Your turn · opponent frozen';
   const moves=game.history(),position=replay===null?game:new Chess();if(replay!==null)for(const san of moves.slice(0,replay))position.move(san);
   const last=position.history({verbose:true}).at(-1);history.replaceChildren(el('h3','Move history'));const timeline=el('div',null,'chess-timeline');for(let i=0;i<moves.length;i++){const b=button((i%2===0?Math.floor(i/2)+1+'. ':'')+(['--','-'].includes(moves[i])?'⏭ Skip':moves[i]),()=>{replay=i+1;selected=null;pending=null;draw();if(!room||result)analyze(game,replay);});b.classList.toggle('selected',replay===i+1);timeline.append(b);}history.append(timeline,button('Start position',()=>{replay=0;selected=null;pending=null;draw();}),button('Live position',()=>{replay=null;draw();if(!room||result)analyze(game,moves.length);}));
   promo.replaceChildren();if(pending){promo.append(el('strong','Promote to'));for(const [p,label] of [['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']])promo.append(button(label,()=>{const value={...pending,promotion:p};pending=null;move(value);}));promo.append(button('Cancel',()=>{pending=null;draw();}));}
   let targets=[];if(selected&&canMove)targets=game.moves({square:selected,verbose:true}).map(m=>m.to);
   const reverse=!!(room?.player===2)!==flipped,rows=position.board();
   for(let i=0;i<64;i++){const pos=reverse?63-i:i,r=Math.floor(pos/8),c=pos%8,piece=rows[r][c],square='abcdefgh'[c]+(8-r);
    const cell=button(piece?glyph[piece.color][piece.type]:'',()=>{if(!canMove||busy)return;if(selected&&targets.includes(square)){if(game.get(selected)?.type==='p'&&/[18]$/.test(square)){pending={from:selected,to:square};draw();return;}move({from:selected,to:square,promotion:'q'});return;}selected=piece?.color===game.turn()?square:null;draw();},'apps-square');
    if(piece){const symbol=el('img',null,'chess-piece-symbol');symbol.src=pieceAsset(piece.color,piece.type);symbol.alt='';symbol.draggable=false;cell.replaceChildren(symbol);const effect=replay===null?(room?room.state.chaos?.effect:effectMap.get(square)):null;if(effect?.square===square){cell.dataset.effect=effect.power;symbol.style.setProperty('--piece-scale',String(effect.scale));}}
    if(i%8===0)cell.append(el('span',String(8-r),'chess-coordinate rank'));if(i>=56)cell.append(el('span','abcdefgh'[c],'chess-coordinate file'));cell.classList.toggle('dark',(r+c)%2===1);cell.classList.toggle('selected',square===selected);cell.classList.toggle('target',targets.includes(square));cell.classList.toggle('last-move',last?.from===square||last?.to===square);cell.classList.toggle('in-check',piece?.type==='k'&&piece.color===position.turn()&&position.isCheck());cell.dataset.square=square;if(piece?.color===game.turn()&&canMove)cell.dataset.draggable='true';cell.setAttribute('aria-label',square+(piece?' '+(piece.color==='w'?'white ':'black ')+({k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'})[piece.type]:''));board.append(cell);
   }
  }else game.forEach((p,i)=>{const cell=button('',()=>{if(canMove&&!busy)move({column:i%7});},'apps-disc');cell.dataset.player=p;cell.dataset.column=i%7;if(lastColumn===i%7&&p)cell.classList.add('last-column');cell.setAttribute('aria-label','Column '+(i%7+1)+', row '+(Math.floor(i/7)+1));board.append(cell);});
  if(!room&&computer&&!result&&player===2){
   if(kind==='chess'){
    if(engineError){status.textContent=engineError;const retry=button('Retry Stockfish',()=>{engineError='';draw();});status.append(' ',retry);}
    else if(!botJob){const job=new AbortController(),fen=chess.fen();botJob=job;
     (sandbox()&&weakBot?Promise.resolve(weakestLegalMove(chess)):botMove(chess,activeBot,botElo,job.signal)).then(choice=>{if(disposed||job.signal.aborted||botJob!==job||room||chess.fen()!==fen)return;if(choice)chess.move(choice);localEffect=null;botJob=null;draw();const ply=chess.history().length-1;if(ply>0&&!autoPilot)analyze(chess,ply);}).catch(e=>{if(job.signal.aborted||disposed||botJob!==job)return;botJob=null;engineError=e.message;draw();});
    }
   }else{clearTimeout(aiTimer);aiTimer=setTimeout(()=>{if(disposed||room||!computer)return;const choices=[3,2,4,1,5,0,6].filter(c=>connectMove(cells,c,2));const c=choices.find(c=>connectWinner(connectMove(cells,c,2))===2)??choices.find(c=>connectWinner(connectMove(cells,c,1))===1)??choices[0];if(c!==undefined){cells=connectMove(cells,c,2);turn=1;}draw();},300);}
  }
  scheduleMagnus();
 }
 async function move(value){
  if(room){const current=room;busy=true;try{const data=await api('/api/rooms/v2',{action:'move',id:current.id,version:current.version,move:value});if(room?.id===current.id){if(kind==='connect4')lastColumn=value.column;adopt(data.room);}}catch(e){status.textContent=e.message;}finally{busy=false;}return;}
  if(kind==='chess'){reviewJob?.abort();reviewJob=null;lastReview=null;try{chess.move(value);localEffect=null;if(sandbox()&&botPaused)freezeTurn();}catch{return;}}else{const next=connectMove(cells,value.column,turn);if(!next)return;lastColumn=value.column;cells=next;turn=3-turn;}selected=null;draw();if(kind==='chess'&&!autoPilot&&(!computer||chess.isGameOver()||sandbox()&&botPaused&&chess.turn()==='w')){const moves=chess.history();analyze(chess,moves.length-(['--','-'].includes(moves.at(-1))?1:0));}
 }
 // Pointer drag is an alternative to the existing click-to-move controls.
 // Do not use native HTML drag images: touch and mouse share one path.
 function clearDrag(){
  if(!drag)return;const current=drag;drag=null;current.ghost?.remove();
  if(current.source)current.source.classList.remove('drag-source');
  for(const cell of board.querySelectorAll('.drag-target'))cell.classList.remove('drag-target');
  if(board.hasPointerCapture?.(current.id))try{board.releasePointerCapture(current.id);}catch{}
 }
 function pointerDown(e){
  if(kind!=='chess'||disposed||e.button!==0||!e.isPrimary)return;
  suppressClick=false;const source=e.target.closest('[data-draggable="true"]');if(!source||busy)return;
  const img=source.querySelector('.chess-piece-symbol');if(!img)return;
  drag={id:e.pointerId,from:source.dataset.square,source,x:e.clientX,y:e.clientY,img,ghost:null,fen:model().fen()};
 }
 function pointerMove(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
  if(!drag.ghost){
   const rect=drag.source.getBoundingClientRect();drag.ghost=drag.img.cloneNode();drag.ghost.className='chess20-drag-ghost';drag.ghost.style.width=rect.width+'px';drag.ghost.style.height=rect.height+'px';document.body.append(drag.ghost);drag.source.classList.add('drag-source');
   for(const m of model().moves({square:drag.from,verbose:true}))board.querySelector('[data-square="'+m.to+'"]')?.classList.add('drag-target');
   try{board.setPointerCapture(e.pointerId);}catch{}
  }
  e.preventDefault();drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
 }
 function pointerUp(e){
  if(!drag||drag.id!==e.pointerId)return;const current=drag;if(!current.ghost){clearDrag();return;}
  suppressClick=true;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-square]');clearDrag();
  if(e.type==='pointercancel'||disposed||busy||!target||!board.contains(target)||model().fen()!==current.fen)return;
  const to=target.dataset.square,choices=model().moves({square:current.from,verbose:true}).filter(m=>m.to===to);
  if(!choices.length){selected=current.from;draw();return;}
  if(choices.some(m=>m.promotion)){selected=current.from;pending={from:current.from,to};draw();return;}
  move({from:current.from,to,promotion:'q'});
 }
 if(kind==='chess'){
  board.addEventListener('pointerdown',pointerDown);board.addEventListener('pointermove',pointerMove);
  board.addEventListener('pointerup',pointerUp);board.addEventListener('pointercancel',pointerUp);
  board.addEventListener('pointerleave',()=>{if(drag&&!drag.ghost)clearDrag();});
  board.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 }
 const clockTimer=kind==='chess'?setInterval(updateClocks,250):null;
 const columnKey=e=>{if(kind!=='connect4'||disposed||!area.isConnected||document.getElementById('root')?.inert||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target?.tagName||'')||e.target?.isContentEditable)return;const n=Number(e.key);if(n>=1&&n<=7){const target=board.querySelector('[data-column="'+(n-1)+'"]');if(target){e.preventDefault();target.click();}}};window.addEventListener('keydown',columnKey);
 const timer=setInterval(async()=>{if(disposed||!room||busy||polling||document.hidden)return;const current=room.id;polling=true;try{const data=await api('/api/rooms/v2?id='+encodeURIComponent(current));if(room?.id===current&&!busy&&data.room.version>room.version)adopt(data.room);}catch(e){status.textContent=e.message;}finally{polling=false;}},1500);
 if(kind==='chess'&&computer){warmStockfish();}draw();if(roomId)api('/api/rooms/v2?id='+encodeURIComponent(roomId)).then(data=>{adopt(data.room);if(!disposed)api('/api/rooms/v2',{action:'queue-ack',id:roomId}).catch(()=>{});}).catch(e=>{if(!disposed){status.textContent=e.message;onRoom?.(null);}});return ()=>{if(kind==='chess'&&!room&&computer){setClock(-1);onSave?.({bot:activeBot,elo:botElo,moves:chess.history(),elapsed:[...elapsed]});}disposed=true;clearInterval(clockTimer);clearDrag();armoryDispose?.();cancelEngine();clearInterval(timer);clearTimeout(aiTimer);window.removeEventListener('keydown',columnKey);};
}
function play2048(area){
 let cells,score,previous=null,touch,finished=false;
 const shell=el('section',null,'puzzle-console'),hud=el('div',null,'puzzle-hud'),board=el('div',null,'apps-2048'),toolbar=el('div',null,'apps-toolbar'),status=el('p','','puzzle-status');
 const stats=['Score','Best','Highest tile'].map(label=>{const box=el('div',null,'puzzle-stat'),value=el('strong','0');box.append(el('span',label),value);hud.append(box);return value;});
 let best=0;try{best=Math.max(0,Number(localStorage.getItem('chroma.2048.best'))||0);}catch{}
 function spawn(){const empty=cells.map((n,i)=>n?null:i).filter(i=>i!==null);if(empty.length)cells[empty[Math.floor(Math.random()*empty.length)]]=Math.random()<.9?2:4;}
 function reset(){cells=Array(16).fill(0);score=0;previous=null;finished=false;spawn();spawn();draw();}
 const undo=button('Undo',()=>{if(previous){cells=previous.cells;score=previous.score;previous=null;finished=false;draw();}});
 function draw(){
  if(score>best){best=score;try{localStorage.setItem('chroma.2048.best',String(best));}catch{}}
  const max=Math.max(...cells);[score,best,max].forEach((v,i)=>stats[i].textContent=v.toLocaleString());
  finished=['left','right','up','down'].every(d=>!slide2048(cells,d).changed);status.textContent=finished?'No moves left — undo or start again.':max>=2048?'2048 reached! Keep going.':'Merge matching tiles';
  undo.disabled=!previous;board.replaceChildren();cells.forEach(n=>{const tile=el('div',n||'','apps-tile');tile.dataset.value=n;if(n>=128)tile.classList.add('high-value');board.append(tile);});
 }
 function move(dir){if(finished||document.getElementById('root')?.inert)return;const next=slide2048(cells,dir);if(!next.changed)return;previous={cells:cells.slice(),score};cells=next.board;score+=next.score;spawn();draw();}
 toolbar.append(button('New round',()=>{if(!score||finished||confirm('Start a new round?'))reset();}),undo);
 const arrows=el('div',null,'puzzle-arrows');for(const [symbol,dir] of [['←','left'],['↑','up'],['↓','down'],['→','right']]){const b=button(symbol,()=>move(dir));b.setAttribute('aria-label','Move '+dir);arrows.append(b);}
 shell.append(hud,toolbar,board,status,arrows,el('p','Arrow keys, WASD or swipe. Undo reverses one move.','apps-hint'));area.append(shell);
 const dirs={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',a:'left',d:'right',w:'up',s:'down'};
 const key=e=>{if(!area.isConnected||!dirs[e.key]||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName||'')||e.target?.isContentEditable||document.getElementById('root')?.inert)return;e.preventDefault();move(dirs[e.key]);};window.addEventListener('keydown',key);
 board.addEventListener('pointerdown',e=>{touch=[e.clientX,e.clientY];board.setPointerCapture(e.pointerId);});
 board.addEventListener('pointercancel',()=>{touch=null;});
 board.addEventListener('pointerup',e=>{if(!touch)return;const dx=e.clientX-touch[0],dy=e.clientY-touch[1];touch=null;if(Math.max(Math.abs(dx),Math.abs(dy))>18)move(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');});
 reset();return ()=>window.removeEventListener('keydown',key);
}
