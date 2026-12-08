const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const button=(text,click,cls='apps-button')=>{const node=el('button',text,cls);node.type='button';node.onclick=click;return node;};
export const mineLevels={easy:{rows:9,cols:9,mines:10},normal:{rows:12,cols:12,mines:24},expert:{rows:16,cols:16,mines:40}};
export function mineNeighbors(i,rows,cols){const r=Math.floor(i/cols),c=i%cols,out=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if((dr||dc)&&r+dr>=0&&r+dr<rows&&c+dc>=0&&c+dc<cols)out.push((r+dr)*cols+c+dc);return out;}
export function seedMines(first,rows,cols,count,random=Math.random){const safe=new Set([first,...mineNeighbors(first,rows,cols)]),pool=Array.from({length:rows*cols},(_,i)=>i).filter(i=>!safe.has(i)),mines=new Set();for(let i=0;i<count;i++){const at=Math.floor(random()*pool.length);mines.add(pool.splice(at,1)[0]);}return mines;}
export function playMines(area){
 const shell=el('section',null,'puzzle-console mines-console'),board=el('div',null,'arcade-mines'),toolbar=el('div',null,'apps-toolbar'),status=el('p','','puzzle-status'),hud=el('div',null,'puzzle-hud');
 const stats=['Mines left','Time','Best time'].map(label=>{const box=el('div',null,'puzzle-stat'),value=el('strong','—');box.append(el('span',label),value);hud.append(box);return value;});
 const difficulty=el('select');difficulty.setAttribute('aria-label','Difficulty');for(const [id,label] of [['easy','Easy · 9×9'],['normal','Medium · 12×12'],['expert','Expert · 16×16']]){const o=el('option',label);o.value=id;difficulty.append(o);}
 let rows,cols,total,mineCount,mines,open,flags,done,flagMode,startedAt,elapsed,best,exploded;
 function seconds(n){return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
 function updateHud(){stats[0].textContent=String(mineCount-flags.size);stats[1].textContent=seconds(elapsed);stats[2].textContent=best===null?'—':seconds(best);}
 function reset(){({rows,cols,mines:mineCount}=mineLevels[difficulty.value]);total=rows*cols;mines=new Set();open=new Set();flags=new Set();done=false;flagMode=false;startedAt=null;elapsed=0;exploded=-1;best=null;try{const stored=localStorage.getItem('chroma.mines.best.'+difficulty.value);if(stored!==null&&Number.isFinite(Number(stored)))best=Number(stored);}catch{}board.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';board.dataset.difficulty=difficulty.value;draw();}
 const around=i=>mineNeighbors(i,rows,cols);
 function count(i){return around(i).filter(j=>mines.has(j)).length;}
 function finish(won){done=won?'won':'lost';elapsed=Math.floor((Date.now()-startedAt)/1000);if(won&&(best===null||elapsed<best)){best=elapsed;try{localStorage.setItem('chroma.mines.best.'+difficulty.value,String(best));}catch{}}}
 function reveal(i){
  if(done||flags.has(i))return;
  if(open.has(i)){const neighbors=around(i);if(count(i)>0&&neighbors.filter(j=>flags.has(j)).length===count(i)){for(const j of neighbors)if(!flags.has(j)&&!open.has(j)&&!done)reveal(j);}return;}
  if(startedAt===null){mines=seedMines(i,rows,cols,mineCount);startedAt=Date.now();}
  if(mines.has(i)){exploded=i;finish(false);draw();return;}
  const queue=[i];while(queue.length){const at=queue.pop();if(open.has(at)||flags.has(at)||mines.has(at))continue;open.add(at);if(!count(at))queue.push(...around(at));}
  if(open.size===total-mineCount)finish(true);draw();
 }
 function flag(i){if(done||open.has(i))return;if(flags.has(i))flags.delete(i);else if(flags.size<mineCount)flags.add(i);draw();}
 const flagButton=button('Flag mode',()=>{flagMode=!flagMode;draw();});
 toolbar.append(difficulty,button('New field',reset),flagButton);difficulty.onchange=reset;
 function draw(){
  updateHud();flagButton.classList.toggle('active',flagMode);flagButton.setAttribute('aria-pressed',String(flagMode));status.textContent=done==='won'?'Field cleared!':done==='lost'?'Mine hit — start a new field.':flagMode?'Flag mode active':'Reveal safe cells or flag a mine';
  const focus=document.activeElement?.dataset?.cell;board.replaceChildren();
  for(let i=0;i<total;i++){const exposed=open.has(i),bomb=done==='lost'&&mines.has(i),marked=flags.has(i),n=exposed?count(i):0,wrong=done==='lost'&&marked&&!mines.has(i);
   const b=button(bomb?'✹':wrong?'×':marked?'⚑':exposed&&n?String(n):'',()=>flagMode&&!exposed?flag(i):reveal(i),'arcade-mine');
   b.dataset.cell=i;b.dataset.open=String(exposed);b.dataset.number=n;b.dataset.mine=String(bomb);b.dataset.flag=String(marked);b.dataset.exploded=String(i===exploded);b.dataset.wrong=String(wrong);b.setAttribute('aria-label','Row '+(Math.floor(i/cols)+1)+', column '+(i%cols+1)+(exposed?', '+n+' adjacent mines':marked?', flagged':', hidden'));b.oncontextmenu=e=>{e.preventDefault();flag(i);};board.append(b);
  }
  if(focus!==undefined)board.querySelector('[data-cell="'+focus+'"]')?.focus({preventScroll:true});
 }
 shell.append(hud,toolbar,board,status,el('p','First click is safe. Right-click to flag; click a revealed number with matching flags to open its neighbors.','apps-hint'));area.append(shell);reset();
 const timer=setInterval(()=>{if(startedAt!==null&&!done){elapsed=Math.floor((Date.now()-startedAt)/1000);updateHud();}},500);
 return ()=>clearInterval(timer);
}
