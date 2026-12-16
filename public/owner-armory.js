import {Chess} from './assets/games/chess.js';
import {mountArmoryEffects} from './armory-effects.js';
import {engineSearch} from './stockfish-engine.js';
import {catalog,title,squareName,squareIndex,footprint,occupant,fromChess,ownerEdit,moveTargets,legalMoves,applyMove,special,pass,chooseVariantMove,proxyFen} from './armory-rules.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='apps-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
function pieceImage(type,side='w'){
 const img=el('img');img.alt='';img.draggable=false;
 img.src=type.length===1?'/assets/games/tournament/'+side+type.toUpperCase()+'.svg':'/assets/games/armory/'+type+(type==='cirno'?'-plush.png':'.svg');return img;
}
function field(label,control){const wrap=el('label',null,'armory-field');wrap.append(el('span',label),control);return wrap;}
function select(options){const s=el('select');for(const [value,name] of options){const o=el('option',name);o.value=value;s.append(o);}return s;}
export function mountArmory(host,{game,bot,elo,onExit,remote}){
 const admin=!remote||remote.admin,ownSide=remote?.side||'w',opponent=remote?.opponent||bot?.name||'Opponent';
 let state=remote?.state||fromChess(game),selected=null,tool=admin?'summon':'move',type='cirno',side=ownSide,filter='all',disposed=false,thinking=false,job=null,notice=admin?'Select a piece, then place it on the board.':'This match uses an admin-edited board.',past=[],epoch=0,assist=false,auto=false,autoTimer=null,requestPending=false,overwrite=true;
 const shell=el('section',null,'armory-shell'),left=el('div',null,'armory-left'),right=el('aside',null,'armory-right'),header=el('header',null,'armory-header'),board=el('div',null,'armory-board'),status=el('div',null,'armory-status'),hint=el('p','','armory-hint'),panel=el('div',null,'armory-panel'),inventory=el('div',null,'armory-inventory'),inspector=el('div',null,'armory-inspector'),log=el('div',null,'armory-log'),tabs=el('div',null,'armory-tabs'),actions=el('div',null,'armory-actions'),filterInput=el('input');
 const badge=el('span',remote?'Online · modified':'Local sandbox','armory-badge'),name=el('h2',admin?'Board editor':'Custom chess');header.append(name,badge);if(admin)header.append(button('Restore standard chess',()=>{if(remote){send({action:'variant-owner',op:'restore'});}else{dispose();onExit();}},'apps-button armory-exit'));const frame=el('div',null,'armory-board-frame');frame.append(board);const effects=mountArmoryEffects(frame,board,ownSide);let seenFx=state.fx?.serial??0;left.append(header,status,frame,hint);right.append(panel);shell.append(left,right);host.append(shell);
 const toolButtons=new Map();
 for(const [id,label] of (admin?[['move','Play'],['summon','Place'],['teleport','Move'],['remove','Erase']]:[['move','Play']])){
  const b=button(label,()=>{tool=id;selected=null;notice=id==='summon'?'Select a piece and an empty square.':id==='remove'?'Click a non-royal piece to remove it.':id==='teleport'?'Select a piece, then a free destination.':'Select one of your pieces and move it.';draw();},'armory-tab');toolButtons.set(id,b);tabs.append(b);
 }
 const sidePicker=select([['w','White'],['b','Black']]);sidePicker.value=side;sidePicker.onchange=()=>{side=sidePicker.value;drawInventory();};
 filterInput.type='search';filterInput.placeholder='Find a piece';filterInput.setAttribute('aria-label','Find a piece');filterInput.oninput=drawInventory;
 const category=select([['all','All pieces'],['custom','Custom'],['standard','Standard']]);category.onchange=()=>{filter=category.value;drawInventory();};
 const itemBar=el('div',null,'armory-search');itemBar.append(filterInput,category);
 const catalogLabel=el('h3','Inventory'),sideLabel=field('Summon for',sidePicker),inventoryArea=el('div',null,'armory-catalog');const overwriteLabel=el('label',null,'armory-overwrite'),overwriteInput=el('input');overwriteInput.type='checkbox';overwriteInput.checked=true;overwriteInput.onchange=()=>overwrite=overwriteInput.checked;overwriteLabel.append(overwriteInput,el('span','Replace occupied squares'));inventoryArea.append(catalogLabel,sideLabel,itemBar,inventory,overwriteLabel);
 panel.append(tabs,inventoryArea,inspector,actions,log);
 function stop(){epoch++;job?.abort();job=null;thinking=false;assist=false;clearTimeout(autoTimer);autoTimer=null;}
 function save(){past.push(state);if(past.length>100)past.shift();}
 function update(out){if(!out)return false;stop();save();state=out.state;notice=out.text;selected=null;draw();return true;}
 async function send(payload){if(!remote||requestPending||disposed)return;requestPending=true;try{await remote.request(payload);}catch(e){notice=e.message;}finally{requestPending=false;if(!disposed)draw();}}
 function edit(input){if(!admin)return false;if(remote){send({action:'variant-owner',...input});return true;}return update(ownerEdit(state,input,ownSide));}
 function play(id,to){if(remote){send({action:'variant-move',piece:id,to});return true;}return update(applyMove(state,id,to));}
 function ability(id){if(remote){send({action:'variant-special',piece:id});return true;}return update(special(state,id));}
 function drawInventory(){
  inventory.replaceChildren();
  for(const p of catalog.filter(p=>(filter==='all'||(filter==='custom'?p.id.length>1:p.id.length===1))&&p.name.toLowerCase().includes(filterInput.value.toLowerCase()))){
   const item=button('',()=>{type=p.id;tool='summon';selected=null;notice=p.description;draw();},'armory-item');item.classList.toggle('selected',p.id===type);item.append(pieceImage(p.id,side),el('span',p.name));item.title=p.description;inventory.append(item);
  }
 }
 function click(at){
  if(disposed||requestPending||effects.busy())return;const p=occupant(state,at),chosen=state.pieces.find(q=>q.id===selected);
  if(tool==='summon'){if(!edit({op:'spawn',type,side,at,replace:overwrite})){notice='Invalid placement.';draw();}return;}
  if(tool==='remove'){if(p)edit({op:'delete',id:p.id});return;}
  if(tool==='teleport'){
   if(chosen&&at!==chosen.at){if(edit({op:'relocate',id:chosen.id,at,replace:overwrite}))return;}
   if(p){selected=p.id;notice='Choose a free destination for '+title(p.type)+'.';draw();}else{notice='Destination is blocked.';draw();}return;
  }
  if(state.winner||state.turn!==ownSide||thinking||assist)return;
  if(chosen&&moveTargets(state,chosen).includes(at)){play(chosen.id,at);return;}
  selected=p?.side===ownSide?p.id:null;draw();
 }
 function draw(){
  if(disposed)return;
  for(const [id,b] of toolButtons)b.classList.toggle('active',id===tool);
  inventoryArea.hidden=!admin||tool!=='summon';if(tool==='summon')drawInventory();
  const p=state.pieces.find(p=>p.id===selected),targets=tool==='move'&&p?moveTargets(state,p):[];
  board.replaceChildren();
  for(let index=0;index<64;index++){
   const at=ownSide==='b'?63-index:index,piece=occupant(state,at),cell=button('',()=>click(at),'armory-square');
   cell.dataset.at=String(at);cell.classList.toggle('dark',(Math.floor(at/8)+at%8)%2===1);cell.classList.toggle('selected',!!p&&piece?.id===p.id);cell.classList.toggle('target',targets.includes(at));
   if(piece){cell.dataset.side=piece.side;cell.dataset.piece=piece.type;if(piece.type==='giant'){cell.classList.add('giant-tile');if((ownSide==='b'?piece.at+9:piece.at)===at){cell.classList.add('giant-anchor');const img=pieceImage(piece.type,piece.side);img.className='armory-piece giant-image';cell.append(img);}}else{const img=pieceImage(piece.type,piece.side);img.className='armory-piece'+(piece.type.length>1?' armory-custom':'')+(piece.type==='cirno'?' armory-fumo':'');cell.append(img);}
    if(piece.type==='mahoraga'&&piece.adapted)cell.append(el('span','◉','armory-adapted'));
   }
   if(index%8===0)cell.append(el('small',String(8-Math.floor(at/8)),'armory-rank'));if(index>=56)cell.append(el('small','abcdefgh'[at%8],'armory-file'));
   cell.setAttribute('aria-label',squareName(at)+(piece?' '+(piece.side==='w'?'white ':'black ')+title(piece.type):' empty'));board.append(cell);
  }
  if(state.fx&&state.fx.serial!==seenFx){seenFx=state.fx.serial;effects.play(state.fx);}
  status.replaceChildren(el('strong',state.winner?(state.winner==='draw'?'Draw':(state.winner===ownSide?'You win':opponent+' wins')):state.turn===ownSide?'Your turn':opponent+' to move'),el('span',state.pieces.length+' pieces · '+(state.frozen?'Opponent frozen':thinking?'Thinking…':remote?'Admin-modified match':'King capture')));
  hint.textContent=notice;
  inspector.replaceChildren();
  const item=tool==='summon'?catalog.find(q=>q.id===type):p?{name:title(p.type),description:catalog.find(q=>q.id===p.type)?.description||'Royal king. Capture ends the match.'}:null;
  if(item){
   const head=el('div',null,'armory-inspector-head');head.append(pieceImage(tool==='summon'?type:p.type,tool==='summon'?side:p.side),el('strong',item.name));inspector.append(head,el('p',item.description));
   if(admin&&p&&tool!=='summon'&&p.type!=='k'){const edits=el('div',null,'armory-piece-edits');edits.append(button('Duplicate',()=>{type=p.type;side=p.side;sidePicker.value=side;tool='summon';selected=null;notice='Choose a destination for the copy.';draw();}),button('Switch side',()=>edit({op:'convert',id:p.id})));inspector.append(edits);}
   if(p&&p.type==='mahoraga')inspector.append(el('small',p.adapted?'Adapted to '+title(p.adapted):'Not yet adapted'));
   if(tool==='move'&&p?.side===state.turn&&['cirno','mahoraga'].includes(p.type)){
    const abilityButton=button(p.type==='cirno'?'Summon ice shards':'Wheel strike',()=>{if(!ability(p.id)){notice='No valid ability targets.';draw();}},'apps-button armory-ability');abilityButton.disabled=state.turn!==ownSide||!!state.winner||thinking||assist||requestPending;inspector.append(abilityButton);
   }
  }else inspector.append(el('p','Select a piece on the board to inspect it.'));
  actions.replaceChildren();
  if(admin){
   const controls=el('section',null,'armory-command'),head=el('h3','Match controls'),grid=el('div',null,'armory-command-grid');
   const add=(label,fn,active=false,destructive=false)=>{const b=button(label,fn,'armory-command-button');b.classList.toggle('active',active);b.classList.toggle('danger',destructive);b.disabled=requestPending;grid.append(b);return b;};
   add(state.frozen?'Release opponent':'Freeze opponent',()=>edit({op:'freeze'}),!!state.frozen);
   add('Give me the turn',()=>edit({op:'turn',side:ownSide}));
   add('Give opponent turn',()=>edit({op:'turn',side:ownSide==='w'?'b':'w'}));
   add('Delete enemy army',()=>edit({op:'purge'}),false,true);
   add('Declare victory',()=>edit({op:'win'}),false,true);
   if(!remote){
    const undo=add('Undo edit',()=>{if(!past.length)return;stop();state=past.pop();seenFx=state.fx?.serial??0;effects.clear();selected=null;notice='Previous board restored.';draw();});undo.disabled=!past.length;
    const best=add(assist?'Calculating…':'Engine move',()=>help());best.disabled=state.turn!==ownSide||!!state.winner||assist;
    add(auto?'Autoplay on':'Autoplay',()=>{auto=!auto;clearTimeout(autoTimer);autoTimer=null;if(!auto&&assist)stop();draw();},auto);
   }
   controls.append(head,grid);actions.append(controls);
  }
  if(remote){const gameActions=el('div',null,'armory-command-grid'),b=button(state.winner?'Vote rematch':'Resign',()=>{if(state.winner||confirm('Resign this match?'))send({action:state.winner?'rematch':'resign'});},'armory-command-button');b.disabled=requestPending;gameActions.append(b);actions.append(gameActions);}
  log.replaceChildren(el('h3','Moves & edits'));for(const line of state.log.slice(-6).reverse())log.append(el('p',line));
  if(!remote&&!state.winner&&state.turn==='b'&&!thinking&&state.frozen!=='b'&&!effects.busy())runBot();
  if(!remote&&auto&&!state.winner&&state.turn==='w'&&!assist&&!autoTimer&&!effects.busy())autoTimer=setTimeout(()=>{autoTimer=null;help();},350);
 }
 async function compatibleMove(snapshot,rating,signal){
  const candidates=legalMoves(snapshot);if(!candidates.length)return null;
  if(snapshot.pieces.some(p=>p.type.length>1))return chooseVariantMove(snapshot,rating);
  // Avoid invalid or excessive-material positions in the standard engine.
  try{
   const fen=proxyFen(snapshot),proxy=new Chess(fen),counts={w:0,b:0},pawns={w:0,b:0};
   for(const row of proxy.board())for(const p of row)if(p){counts[p.color]++;if(p.type==='p')pawns[p.color]++;}
   const enemy=snapshot.turn==='w'?'b':'w',king=proxy.board().flat().find(p=>p?.type==='k'&&p.color===enemy);
   if(rating>=500&&king&&!proxy.isAttacked(king.square,snapshot.turn)&&counts.w<=16&&counts.b<=16&&pawns.w<=8&&pawns.b<=8){
    const answer=await engineSearch(fen,{ms:rating>=3000?500:220,elo:rating>=1320&&rating<3200?rating:null,lane:'armory',signal});
    const from=squareIndex(answer.move.slice(0,2)),to=squareIndex(answer.move.slice(2,4)),match=candidates.find(m=>m.from===from&&m.to===to);if(match)return match;
   }
  }catch(e){if(signal.aborted)throw e;}
  if(signal.aborted)throw Error('Canceled');
  return chooseVariantMove(snapshot,rating);
 }
 async function runBot(){
  const token=++epoch,snapshot=state,controller=new AbortController();job=controller;thinking=true;status.lastChild.textContent='Thinking…';
  try{const m=await compatibleMove(snapshot,elo,controller.signal);if(disposed||token!==epoch||state!==snapshot)return;thinking=false;job=null;if(m)update(applyMove(snapshot,m.id,m.to));else{save();state=pass(state);notice='No bot moves available.';draw();}}
  catch(e){if(disposed||token!==epoch)return;thinking=false;job=null;const m=chooseVariantMove(snapshot,elo);if(m)update(applyMove(snapshot,m.id,m.to));else{save();state=pass(state);draw();}}
 }
 async function help(){
  if(disposed||state.turn!=='w'||state.winner||assist)return;
  const token=++epoch,snapshot=state,controller=new AbortController();job=controller;assist=true;draw();
  try{const m=await compatibleMove(snapshot,25000,controller.signal);if(disposed||token!==epoch||state!==snapshot)return;assist=false;job=null;if(m)update(applyMove(snapshot,m.id,m.to));else{auto=false;notice='No available move.';draw();}}
  catch(e){if(disposed||token!==epoch)return;assist=false;job=null;auto=false;notice=e.message;draw();}
 }
 effects.onDone=()=>{if(!disposed)draw();};
 function dispose(){if(disposed)return;disposed=true;stop();effects.dispose();shell.remove();}
 dispose.remote=!!remote;dispose.sync=next=>{if(disposed)return;if(next.fx?.serial===state.fx?.serial&&JSON.stringify(next)===JSON.stringify(state))return;state=next;selected=null;notice=next.log.at(-1)||'Admin-modified match.';draw();};draw();return dispose;
}
