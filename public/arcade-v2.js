const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const button=(text,click,cls='apps-button')=>{const node=el('button',text,cls);node.type='button';node.onclick=click;return node;};
const around=(i,n)=>{const r=Math.floor(i/n),c=i%n,out=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if((dr||dc)&&r+dr>=0&&r+dr<n&&c+dc>=0&&c+dc<n)out.push((r+dr)*n+c+dc);return out;};
export function playMines(area){
 const size=9,total=81,mineCount=10,board=el('div',null,'arcade-mines'),status=el('p','','apps-status'),toolbar=el('div',null,'apps-toolbar');
 let mines,open,flags,done,flagMode,started;
 function reset(){mines=new Set();open=new Set();flags=new Set();done=false;flagMode=false;started=false;draw();}
 function seed(first){const safe=new Set([first,...around(first,size)]),pool=Array.from({length:total},(_,i)=>i).filter(i=>!safe.has(i));for(let i=0;i<mineCount;i++){const at=Math.floor(Math.random()*pool.length);mines.add(pool.splice(at,1)[0]);}started=true;}
 function count(i){return around(i,size).filter(j=>mines.has(j)).length;}
 function reveal(i){if(done||flags.has(i)||open.has(i))return;if(!started)seed(i);if(mines.has(i)){done='lost';draw();return;}const queue=[i];while(queue.length){const at=queue.pop();if(open.has(at)||flags.has(at)||mines.has(at))continue;open.add(at);if(!count(at))queue.push(...around(at,size));}if(open.size===total-mineCount)done='won';draw();}
 function flag(i){if(done||open.has(i))return;if(flags.has(i))flags.delete(i);else if(flags.size<mineCount)flags.add(i);draw();}
 const flagButton=button('Flag mode: off',()=>{flagMode=!flagMode;draw();});
 toolbar.append(button('New field',reset),flagButton);
 function draw(){flagButton.textContent='Flag mode: '+(flagMode?'on':'off');status.textContent=done==='won'?'Field cleared!':done==='lost'?'Mine hit — try again.':(mineCount-flags.size)+' flags left · '+open.size+' safe cells';board.replaceChildren();for(let i=0;i<total;i++){const exposed=open.has(i),bomb=done==='lost'&&mines.has(i),marked=flags.has(i),n=exposed?count(i):0;const b=button(bomb?'✹':marked?'⚑':exposed&&n?String(n):'',()=>flagMode?flag(i):reveal(i),'arcade-mine');b.dataset.open=String(exposed);b.dataset.number=n;b.dataset.mine=String(bomb);b.setAttribute('aria-label','Row '+(Math.floor(i/size)+1)+', column '+(i%size+1)+(exposed?', '+n+' adjacent mines':marked?', flagged':', hidden'));b.oncontextmenu=e=>{e.preventDefault();flag(i);};board.append(b);}}
 area.append(toolbar,status,board,el('p','First click is safe. Right-click or turn on flag mode to mark a mine.','apps-hint'));reset();return ()=>{};
}
