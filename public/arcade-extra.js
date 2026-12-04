const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='apps-button')=>{const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;};
const textInput=label=>{const n=el('input');n.setAttribute('aria-label',label);n.placeholder=label;n.autocomplete='off';return n;};

export function playBattleship(area){
 const size=10,ships=[5,4,3,3,2],status=el('p','','apps-status'),boards=el('div',null,'fleet-boards'),toolbar=el('div',null,'apps-toolbar');let fleets,shots,turn,done,hidden;
 function fleet(){const result=new Set();for(const length of ships){const options=[];for(let i=0;i<100;i++)for(const [dr,dc] of [[1,0],[0,1]]){const cells=Array.from({length},(_,j)=>[Math.floor(i/10)+dr*j,i%10+dc*j]);if(cells.every(([r,c])=>r<10&&c<10&&!result.has(r*10+c)))options.push(cells.map(([r,c])=>r*10+c));}const cells=options[Math.floor(Math.random()*options.length)];for(const i of cells)result.add(i);}return result;}
 function reset(){fleets=[fleet(),fleet()];shots=[new Set(),new Set()];turn=0;done=false;hidden=true;draw();}
 function fire(i){if(done||hidden||shots[turn].has(i))return;shots[turn].add(i);if([...fleets[1-turn]].every(x=>shots[turn].has(x)))done=true;else{turn=1-turn;hidden=true;}draw();}
 const reveal=button('Reveal your board',()=>{hidden=false;draw();});
 function draw(){status.textContent=done?'Player '+(turn+1)+' wins!':hidden?'Pass device to Player '+(turn+1):'Player '+(turn+1)+' — choose a target';reveal.hidden=!hidden||done;boards.replaceChildren();if(hidden&&!done)return;for(let k=0;k<2;k++){const enemy=k===1,p=enemy?1-turn:turn,grid=el('div',null,'fleet-grid'),panel=el('div');panel.append(el('h3',enemy?'Enemy waters':'Your fleet'),grid);for(let i=0;i<100;i++){const shot=shots[1-p].has(i),ship=fleets[p].has(i),state=shot?(ship?'hit':'miss'):ship&&!enemy?'ship':'empty';const b=button(state==='hit'?'×':state==='miss'?'·':'',()=>enemy&&fire(i),'fleet-cell');b.dataset.state=state;b.disabled=!enemy||done||shot;b.setAttribute('aria-label','Row '+(Math.floor(i/10)+1)+', column '+(i%10+1)+', '+state);grid.append(b);}boards.append(panel);}}
 toolbar.append(button('New match',reset),reveal);area.append(toolbar,status,boards,el('p','Local pass-and-play. Fleets are randomized, and each player fires once per turn.','apps-hint'));reset();return ()=>{};
}

export function playTypeRush(area){
 const passages=['The quiet rain settled over the city while the last train rolled toward the station.','Small steps build momentum. Focus on accuracy, keep a steady rhythm, and finish strong.','A bright morning brings new ideas and a chance to turn an ordinary day into something unexpected.','Practice makes difficult movements feel natural. Speed follows accuracy, patience, and repetition.'];
 const passage=el('div',null,'type-passage'),input=el('textarea'),status=el('p','','apps-status'),toolbar=el('div',null,'apps-toolbar');let target,start,finished,index=-1;
 input.placeholder='Type the passage here';input.setAttribute('aria-label','Type the passage');input.spellcheck=false;input.autocapitalize='off';
 function reset(){index=(index+1)%passages.length;target=passages[index];start=0;finished=false;input.value='';input.disabled=false;input.maxLength=target.length;render();}
 function render(){const value=input.value;passage.replaceChildren();for(let i=0;i<target.length;i++){const c=el('span',target[i]);c.dataset.state=i<value.length?(value[i]===target[i]?'correct':'wrong'):i===value.length?'current':'pending';passage.append(c);}const elapsed=Math.max(1,(performance.now()-(start||performance.now()))/1000),correct=[...value].filter((v,i)=>v===target[i]).length;status.textContent=(start?Math.round(correct/5/(elapsed/60)):0)+' WPM · '+(value.length?Math.round(correct/value.length*100):100)+'% accuracy'+(finished?' · Finished':'');}
 input.oninput=()=>{if(!start)start=performance.now();if(input.value.length===target.length){finished=true;input.disabled=true;}render();};
 toolbar.append(button('Next passage',reset));area.append(toolbar,status,passage,input);reset();const timer=setInterval(()=>{if(start&&!finished)render();},500);return ()=>clearInterval(timer);
}

const shapes=[[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[0,1,1],[1,1,0]],[[1,1,0],[0,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]]];
export function playBlockfall(area){
 const cols=10,rows=20,canvas=el('canvas',null,'blockfall-board'),ctx=canvas.getContext('2d'),status=el('p','','apps-status'),toolbar=el('div',null,'apps-toolbar');canvas.width=300;canvas.height=600;canvas.setAttribute('aria-label','Falling-block game');
 const colors=['#161a25','#58c9e5','#f6d16c','#ae86ef','#63d39b','#f27583','#7d9dec','#f5a66b'];let board,piece,score,lines,done,paused,timer;
 function spawn(){const id=1+Math.floor(Math.random()*shapes.length),shape=shapes[id-1].map(row=>row.slice());piece={id,shape,x:Math.floor((cols-shape[0].length)/2),y:0};if(!fits(piece))done=true;}
 function fits(p){return p.shape.every((row,r)=>row.every((v,c)=>!v||(p.x+c>=0&&p.x+c<cols&&p.y+r>=0&&p.y+r<rows&&!board[p.y+r][p.x+c])));}
 function render(){ctx.fillStyle=colors[0];ctx.fillRect(0,0,300,600);function square(x,y,n){ctx.fillStyle=colors[n];ctx.fillRect(x*30+1,y*30+1,28,28);}for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)if(board[r][c])square(c,r,board[r][c]);if(!done)piece.shape.forEach((row,r)=>row.forEach((v,c)=>{if(v)square(piece.x+c,piece.y+r,piece.id);}));status.textContent='Score '+score+' · '+lines+' lines'+(done?' · Game over':paused?' · Paused':'');}
 function reset(){board=Array.from({length:rows},()=>Array(cols).fill(0));score=lines=0;done=paused=false;spawn();render();}
 function lock(){piece.shape.forEach((row,r)=>row.forEach((v,c)=>{if(v)board[piece.y+r][piece.x+c]=piece.id;}));const kept=board.filter(row=>row.some(v=>!v)),cleared=rows-kept.length;lines+=cleared;score+=[0,100,300,500,800][cleared]||0;board=[...Array.from({length:cleared},()=>Array(cols).fill(0)),...kept];spawn();}
 function move(dx,dy){const next={...piece,x:piece.x+dx,y:piece.y+dy};if(fits(next)){piece=next;return true;}if(dy>0)lock();return false;}
 function control(key){if(done||paused)return;if(key==='left')move(-1,0);else if(key==='right')move(1,0);else if(key==='down')move(0,1);else if(key==='drop'){while(fits({...piece,y:piece.y+1})){piece.y++;score++;}lock();}else if(key==='rotate'){const shape=piece.shape[0].map((_,i)=>piece.shape.map(row=>row[i]).reverse());for(const dx of [0,-1,1,-2,2]){const next={...piece,x:piece.x+dx,shape};if(fits(next)){piece=next;break;}}}render();}
 const key=e=>{if(!area.isConnected||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)||document.getElementById('root')?.inert)return;const name={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'rotate',' ':'drop'}[e.key];if(name){e.preventDefault();control(name);}};window.addEventListener('keydown',key);
 toolbar.append(button('New game',reset),button('Pause / resume',()=>{paused=!paused;render();}));const controls=el('div',null,'apps-toolbar');for(const [label,k] of [['←','left'],['→','right'],['Rotate','rotate'],['↓','down'],['Drop','drop']])controls.append(button(label,()=>control(k)));area.append(toolbar,status,canvas,controls,el('p','Arrows to move and rotate; Space to drop.','apps-hint'));reset();timer=setInterval(()=>{if(!done&&!paused&&!document.hidden&&!document.getElementById('root')?.inert){move(0,1);render();}},650);return ()=>{clearInterval(timer);window.removeEventListener('keydown',key);};
}

export function playDrawGuess(area){
 const words=['castle','penguin','rainbow','telescope','volcano','robot','umbrella','guitar','octopus','spaceship','cactus','bicycle'];
 const canvas=el('canvas',null,'drawguess-board');canvas.width=680;canvas.height=400;canvas.setAttribute('aria-label','Drawing canvas');const ctx=canvas.getContext('2d'),status=el('p','','apps-status'),toolbar=el('div',null,'apps-toolbar'),guess=textInput('Guess the word'),form=el('form',null,'apps-toolbar'),color=el('input');color.type='color';color.value='#252838';color.setAttribute('aria-label','Brush color');let word,shown=false,drawing=false,round=0,score=0,finished=false;
 const clear=()=>{ctx.fillStyle='#f7f5ef';ctx.fillRect(0,0,canvas.width,canvas.height);};
 function reset(){word=words[Math.floor(Math.random()*words.length)];shown=false;finished=false;round++;guess.value='';clear();render();}
 const show=button('Show word to artist',()=>{shown=!shown;render();});function render(){status.textContent=finished?'Correct! Score '+score:shown?'Artist: '+word:'Round '+round+' · Score '+score+' · Guess the drawing';show.textContent=shown?'Hide word':'Show word to artist';guess.disabled=finished||shown;}
 function pos(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];}
 canvas.onpointerdown=e=>{if(finished)return;drawing=true;canvas.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...pos(e));};canvas.onpointermove=e=>{if(!drawing)return;ctx.strokeStyle=color.value;ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineTo(...pos(e));ctx.stroke();};canvas.onpointerup=canvas.onpointercancel=()=>{drawing=false;};
 const submit=el('button','Guess','apps-button');submit.type='submit';form.append(guess,submit);form.onsubmit=e=>{e.preventDefault();if(shown||finished)return;if(guess.value.trim().toLowerCase()===word){score++;finished=true;render();}else status.textContent='Not quite — try again.';guess.value='';};
 toolbar.append(button('New round',reset),show,button('Clear canvas',clear),color);area.append(toolbar,status,canvas,form,el('p','Local party mode: the artist reveals the word privately, hides it, then draws for the other players.','apps-hint'));reset();return ()=>{};
}
