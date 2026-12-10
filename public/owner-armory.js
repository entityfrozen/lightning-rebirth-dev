import {Chess} from './assets/games/chess.js';
import {engineSearch} from './stockfish-engine.js';
import {catalog,title,squareName,squareIndex,footprint,occupant,fromChess,summon,removePiece,teleport,changeSide,moveTargets,legalMoves,applyMove,special,pass,chooseVariantMove,proxyFen} from './armory-rules.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='apps-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
function pieceImage(type,side='w'){
 const img=el('img');img.alt='';img.draggable=false;
 img.src=type.length===1?'/assets/games/staunton/'+side+type.toUpperCase()+'.svg':'/assets/games/armory/'+type+'.svg';return img;
}
function field(label,control){const wrap=el('label',null,'armory-field');wrap.append(el('span',label),control);return wrap;}
function select(options){const s=el('select');for(const [value,name] of options){const o=el('option',name);o.value=value;s.append(o);}return s;}
export function mountArmory(host,{game,bot,elo,onExit}){
 let state=fromChess(game),selected=null,tool='summon',type='cirno',side='w',filter='all',freeze=false,disposed=false,thinking=false,job=null,notice='Choose a piece and click an empty square.',past=[],epoch=0,assist=false,auto=false,autoTimer=null;
 const shell=el('section',null,'armory-shell'),left=el('div',null,'armory-left'),right=el('aside',null,'armory-right'),header=el('header',null,'armory-header'),board=el('div',null,'armory-board'),status=el('div',null,'armory-status'),hint=el('p','','armory-hint'),panel=el('div',null,'armory-panel'),inventory=el('div',null,'armory-inventory'),inspector=el('div',null,'armory-inspector'),log=el('div',null,'armory-log'),tabs=el('div',null,'armory-tabs'),actions=el('div',null,'armory-actions'),filterInput=el('input');
 const badge=el('span','Sandbox','armory-badge'),name=el('h2','Piece editor');header.append(name,badge,button('Return to standard chess',()=>{dispose();onExit();},'apps-button armory-exit'));left.append(header,status,board,hint);right.append(panel);shell.append(left,right);host.append(shell);
 const toolButtons=new Map();
 for(const [id,label] of [['summon','Summon'],['move','Play'],['teleport','Teleport'],['remove','Remove']]){
  const b=button(label,()=>{tool=id;selected=null;notice=id==='summon'?'Select a piece and an empty square.':id==='remove'?'Click a non-royal piece to remove it.':id==='teleport'?'Select a piece, then a free destination.':'Select one of your pieces and move it.';draw();},'armory-tab');toolButtons.set(id,b);tabs.append(b);
 }
 const sidePicker=select([['w','White'],['b','Black']]);sidePicker.onchange=()=>{side=sidePicker.value;drawInventory();};
 filterInput.type='search';filterInput.placeholder='Find a piece';filterInput.setAttribute('aria-label','Find a piece');filterInput.oninput=drawInventory;
 const category=select([['all','All pieces'],['custom','Custom'],['standard','Standard']]);category.onchange=()=>{filter=category.value;drawInventory();};
 const itemBar=el('div',null,'armory-search');itemBar.append(filterInput,category);
 const catalogLabel=el('h3','Inventory'),sideLabel=field('Summon for',sidePicker),inventoryArea=el('div',null,'armory-catalog');inventoryArea.append(catalogLabel,sideLabel,itemBar,inventory);
 panel.append(tabs,inventoryArea,inspector,actions,log);
 function stop(){epoch++;job?.abort();job=null;thinking=false;assist=false;clearTimeout(autoTimer);autoTimer=null;}
 function save(){past.push(state);if(past.length>100)past.shift();}
 function update(out){if(!out)return false;stop();save();state=out.state;notice=out.text;selected=null;draw();return true;}
 function skipBlack(){if(freeze&&state.turn==='b'&&!state.winner){save();state=pass(state);notice=bot.name+' skipped a turn.';}}
 function drawInventory(){
  inventory.replaceChildren();
  for(const p of catalog.filter(p=>(filter==='all'||(filter==='custom'?p.id.length>1:p.id.length===1))&&p.name.toLowerCase().includes(filterInput.value.toLowerCase()))){
   const item=button('',()=>{type=p.id;tool='summon';selected=null;notice=p.description;draw();},'armory-item');item.classList.toggle('selected',p.id===type);item.append(pieceImage(p.id,side),el('span',p.name));item.title=p.description;inventory.append(item);
  }
 }
 function click(at){
  if(disposed)return;const p=occupant(state,at),chosen=state.pieces.find(q=>q.id===selected);
  if(tool==='summon'){const out=summon(state,type,side,at);if(!update(out)){notice='That piece needs a clear footprint.';draw();}return;}
  if(tool==='remove'){if(p&&!update(removePiece(state,p.id))){notice='Royal kings cannot be deleted.';draw();}return;}
  if(tool==='teleport'){
   if(chosen&&(!p||p.id===chosen.id)){if(update(teleport(state,chosen.id,at)))return;}
   if(p){selected=p.id;notice='Choose a free destination for '+title(p.type)+'.';draw();}else{notice='Destination is blocked.';draw();}return;
  }
  if(state.winner||state.turn!=='w'||thinking||assist)return;
  if(chosen&&moveTargets(state,chosen).includes(at)){update(applyMove(state,chosen.id,at));return;}
  selected=p?.side==='w'?p.id:null;draw();
 }
 function draw(){
  if(disposed)return;skipBlack();
  for(const [id,b] of toolButtons)b.classList.toggle('active',id===tool);
  inventoryArea.hidden=tool!=='summon';if(tool==='summon')drawInventory();
  const p=state.pieces.find(p=>p.id===selected),targets=tool==='move'&&p?moveTargets(state,p):[];
  board.replaceChildren();
  for(let at=0;at<64;at++){
   const piece=occupant(state,at),cell=button('',()=>click(at),'armory-square');
   cell.classList.toggle('dark',(Math.floor(at/8)+at%8)%2===1);cell.classList.toggle('selected',!!p&&piece?.id===p.id);cell.classList.toggle('target',targets.includes(at));
   if(piece){cell.dataset.side=piece.side;if(piece.type==='giant'){cell.classList.add('giant-tile');if(piece.at===at){cell.classList.add('giant-anchor');const img=pieceImage(piece.type,piece.side);img.className='armory-piece giant-image';cell.append(img);}}else{const img=pieceImage(piece.type,piece.side);img.className='armory-piece';cell.append(img);}
    if(piece.type==='mahoraga'&&piece.adapted)cell.append(el('span','◉','armory-adapted'));
   }
   if(at%8===0)cell.append(el('small',String(8-Math.floor(at/8)),'armory-rank'));if(at>=56)cell.append(el('small','abcdefgh'[at%8],'armory-file'));
   cell.setAttribute('aria-label',squareName(at)+(piece?' '+(piece.side==='w'?'white ':'black ')+title(piece.type):' empty'));board.append(cell);
  }
  status.replaceChildren(el('strong',state.winner?(state.winner==='w'?'You':'Bot')+' captured the king':state.turn==='w'?'Your turn':bot.name+' to move'),el('span',state.pieces.length+' pieces · '+(freeze?'Bot frozen':thinking?'Thinking…':'King capture')));
  hint.textContent=notice;
  inspector.replaceChildren();
  const item=tool==='summon'?catalog.find(q=>q.id===type):p?{name:title(p.type),description:catalog.find(q=>q.id===p.type)?.description||'Royal king. Capture ends the match.'}:null;
  if(item){
   const head=el('div',null,'armory-inspector-head');head.append(pieceImage(tool==='summon'?type:p.type,tool==='summon'?side:p.side),el('strong',item.name));inspector.append(head,el('p',item.description));
   if(p&&tool!=='summon'&&p.type!=='k'){const edits=el('div',null,'armory-piece-edits');edits.append(button('Duplicate',()=>{type=p.type;side=p.side;sidePicker.value=side;tool='summon';selected=null;notice='Choose a destination for the copy.';draw();}),button('Switch side',()=>update(changeSide(state,p.id))));inspector.append(edits);}
   if(p&&p.type==='mahoraga')inspector.append(el('small',p.adapted?'Adapted to '+title(p.adapted):'Not yet adapted'));
   if(tool==='move'&&p?.side===state.turn&&['cirno','mahoraga'].includes(p.type)){
    const ability=button(p.type==='cirno'?'Summon ice shards':'Wheel strike',()=>{if(!update(special(state,p.id))){notice='No valid ability targets.';draw();}},'apps-button armory-ability');ability.disabled=state.turn!=='w'||!!state.winner||thinking||assist;inspector.append(ability);
   }
  }else inspector.append(el('p','Select a piece on the board to inspect it.'));
  actions.replaceChildren();
  const freezeButton=button(freeze?'Unfreeze bot':'Freeze bot',()=>{stop();freeze=!freeze;draw();});freezeButton.classList.toggle('active',freeze);
  const undo=button('Undo',()=>{if(!past.length)return;stop();state=past.pop();if(state.turn==='b'&&past.length)state=past.pop();selected=null;notice='Previous board restored.';draw();});undo.disabled=!past.length;
  const best=button(assist?'Calculating…':'Engine move',()=>help());best.disabled=state.turn!=='w'||!!state.winner||assist;
  const pilot=button(auto?'Autoplay on':'Autoplay',()=>{auto=!auto;clearTimeout(autoTimer);autoTimer=null;if(!auto&&assist)stop();draw();});pilot.classList.toggle('active',auto);pilot.disabled=!!state.winner;
  const skip=button('Skip turn',()=>{stop();save();state=pass(state);notice='Turn skipped.';draw();});skip.disabled=!!state.winner;
  actions.append(freezeButton,undo,best,pilot,skip);
  log.replaceChildren(el('h3','Moves & edits'));for(const line of state.log.slice(-6).reverse())log.append(el('p',line));
  if(!state.winner&&state.turn==='b'&&!thinking&&!freeze)runBot();
  if(auto&&!state.winner&&state.turn==='w'&&!assist&&!autoTimer)autoTimer=setTimeout(()=>{autoTimer=null;help();},350);
 }
 async function compatibleMove(snapshot,rating,signal){
  const candidates=legalMoves(snapshot);if(!candidates.length)return null;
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
 function dispose(){if(disposed)return;disposed=true;stop();shell.remove();}
 draw();return dispose;
}
