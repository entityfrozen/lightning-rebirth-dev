const el = (tag, text, cls) => {
 const node = document.createElement(tag);
 if (text != null) node.textContent = text;
 if (cls) node.className = cls;
 return node;
};
const button = (text, click, cls = 'apps-button') => {
 const node = el('button', text, cls);
 node.type = 'button';
 node.onclick = click;
 return node;
};
const shapes = [[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[0,1,1],[1,1,0]],[[1,1,0],[0,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]]];
const colors = ['#101522','#39d8ed','#f7cb58','#b28aff','#50dca1','#ff647c','#6498ff','#ff9a5c'];
const format = n => n.toLocaleString('en-US');

function metric(label) {
 const box = el('div', null, 'arcade-metric');
 const value = el('strong', '0');
 box.append(el('span', label), value);
 return {box, set: n => { const text = format(n); if (value.textContent !== text) value.textContent = text; }};
}
function canvasBoard(width, height, cls, label) {
 const canvas = el('canvas', null, cls);
 const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
 canvas.width = Math.round(width * scale);
 canvas.height = Math.round(height * scale);
 canvas.setAttribute('aria-label', label);
 const ctx = canvas.getContext('2d');
 ctx.scale(canvas.width / width, canvas.height / height);
 return {canvas, ctx};
}
function overlay(title, detail, action, callback) {
 const layer = el('div', null, 'arcade-overlay');
 const heading = el('h3', title), message = el('p', detail);
 const btn = button(action, callback, 'apps-button arcade-primary');
 layer.append(heading, message, btn);
 layer.hidden = true;
 return {layer, show(t,d,a){heading.textContent=t;message.textContent=d;btn.textContent=a;layer.hidden=false;},hide(){layer.hidden=true;}};
}
function bestScore(key) {
 let value = 0;
 try { value = Math.max(0, Number(localStorage.getItem(key)) || 0); } catch {}
 return {get value(){return value;}, update(score){if(score>value){value=score;try{localStorage.setItem(key,String(value));}catch{}}}};
}
function inactive(area) {
 return !area.isConnected || document.hidden || document.getElementById('root')?.inert;
}
function inputTarget(event) {
 return /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName || '') || event.target?.isContentEditable;
}
function tile(ctx, x, y, size, id, ghost = false) {
 const color = colors[id], inset = 1.5, side = size - inset*2;
 ctx.save();
 ctx.beginPath();
 ctx.roundRect(x+inset,y+inset,side,side,Math.min(5,size/6));
 if (ghost) {
  ctx.globalAlpha=.5; ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();
 } else {
  const fill=ctx.createLinearGradient(x,y,x+size,y+size);
  fill.addColorStop(0,color);fill.addColorStop(1,color+'99');
  ctx.fillStyle=fill;ctx.fill();
  ctx.strokeStyle='#ffffff55';ctx.lineWidth=1;ctx.stroke();
  ctx.fillStyle='#ffffff27';ctx.fillRect(x+5,y+4,size-10,2);
  ctx.fillStyle='#00000027';ctx.fillRect(x+5,y+size-6,size-10,2);
 }
 ctx.restore();
}

export function playTetris(area) {
 const cols=10, rows=20, cell=30;
 const shell=el('div',null,'arcade-console tetris-console');
 const layout=el('div',null,'tetris-layout'), well=el('div',null,'arcade-well');
 const side=el('aside',null,'tetris-sidebar'), hud=el('div',null,'arcade-hud');
 const scoreView=metric('Score'), linesView=metric('Lines'), bestView=metric('Best');
 const best=bestScore('chroma.arcade.tetris.best');
 const {canvas,ctx}=canvasBoard(300,600,'blockfall-board','Tetris playfield');
 const preview=canvasBoard(112,92,'tetris-preview','Next piece');
 const nextPanel=el('div',null,'tetris-next');
 const status=el('p','Ready','arcade-feedback'), controls=el('div',null,'arcade-controls');
 let board,piece,nextId,score,lines,done,paused,timer,flashTimer;
 const randomId=()=>1+Math.floor(Math.random()*shapes.length);
 const pause=button('Pause',togglePause);
 const modal=overlay('Paused','Take your time.','Resume',()=>done?reset():togglePause());
 function fits(p) {
  return p.shape.every((row,r)=>row.every((v,c)=>!v||(p.x+c>=0&&p.x+c<cols&&p.y+r>=0&&p.y+r<rows&&!board[p.y+r][p.x+c])));
 }
 function spawn() {
  const id=nextId, shape=shapes[id-1].map(row=>row.slice());
  nextId=randomId();
  piece={id,shape,x:Math.floor((cols-shape[0].length)/2),y:0};
  done=!fits(piece);
 }
 function renderPreview() {
  const p=preview.ctx, shape=shapes[nextId-1], size=23;
  p.clearRect(0,0,112,92);
  const x=(112-shape[0].length*size)/2,y=(92-shape.length*size)/2;
  shape.forEach((row,r)=>row.forEach((v,c)=>{if(v)tile(p,x+c*size,y+r*size,size,nextId);}));
 }
 function render() {
  ctx.fillStyle='#090e19';ctx.fillRect(0,0,300,600);
  ctx.strokeStyle='#ffffff0c';ctx.lineWidth=1;ctx.beginPath();
  for(let x=1;x<cols;x++){ctx.moveTo(x*cell+.5,0);ctx.lineTo(x*cell+.5,600);}
  for(let y=1;y<rows;y++){ctx.moveTo(0,y*cell+.5);ctx.lineTo(300,y*cell+.5);}
  ctx.stroke();
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)if(board[r][c])tile(ctx,c*cell,r*cell,cell,board[r][c]);
  if(!done){
   let ghost={...piece};
   while(fits({...ghost,y:ghost.y+1}))ghost.y++;
   if(ghost.y!==piece.y)ghost.shape.forEach((row,r)=>row.forEach((v,c)=>{if(v)tile(ctx,(ghost.x+c)*cell,(ghost.y+r)*cell,cell,ghost.id,true);}));
   piece.shape.forEach((row,r)=>row.forEach((v,c)=>{if(v)tile(ctx,(piece.x+c)*cell,(piece.y+r)*cell,cell,piece.id);}));
  }
  best.update(score);scoreView.set(score);linesView.set(lines);bestView.set(best.value);
  renderPreview();
  pause.textContent=paused?'Resume':'Pause';pause.disabled=done;
  if(done)modal.show('Game over',format(score)+' points · '+lines+' lines','Play again');
  else if(paused)modal.show('Paused','Your board is right where you left it.','Resume');
  else modal.hide();
 }
 function reset(){
  clearTimeout(flashTimer);well.classList.remove('arcade-line-flash');
  board=Array.from({length:rows},()=>Array(cols).fill(0));score=lines=0;done=paused=false;
  nextId=randomId();spawn();status.textContent='Clear lines to score';render();
 }
 function lock(){
  piece.shape.forEach((row,r)=>row.forEach((v,c)=>{if(v)board[piece.y+r][piece.x+c]=piece.id;}));
  const kept=board.filter(row=>row.some(v=>!v)),cleared=rows-kept.length;
  lines+=cleared;score+=[0,100,300,500,800][cleared]||0;
  board=[...Array.from({length:cleared},()=>Array(cols).fill(0)),...kept];
  if(cleared){
   status.textContent=cleared===4?'TETRIS! +800':cleared+' line'+(cleared===1?'':'s')+' cleared';
   well.classList.remove('arcade-line-flash');void well.offsetWidth;well.classList.add('arcade-line-flash');
   clearTimeout(flashTimer);flashTimer=setTimeout(()=>well.classList.remove('arcade-line-flash'),300);
  }
  spawn();
 }
 function move(dx,dy){
  const candidate={...piece,x:piece.x+dx,y:piece.y+dy};
  if(fits(candidate)){piece=candidate;return;}
  if(dy>0)lock();
 }
 function togglePause(){if(!done){paused=!paused;render();}}
 function control(key){
  if(done||paused||inactive(area))return;
  if(key==='left')move(-1,0);
  else if(key==='right')move(1,0);
  else if(key==='down')move(0,1);
  else if(key==='drop'){while(fits({...piece,y:piece.y+1})){piece.y++;score++;}lock();}
  else if(key==='rotate'){
   const shape=piece.shape[0].map((_,i)=>piece.shape.map(row=>row[i]).reverse());
   for(const dx of [0,-1,1,-2,2]){const candidate={...piece,x:piece.x+dx,shape};if(fits(candidate)){piece=candidate;break;}}
  }
  render();
 }
 const key=event=>{
  if(inactive(area)||inputTarget(event))return;
  if(event.code==='KeyP'){event.preventDefault();if(!event.repeat)togglePause();return;}
  if(event.code==='Space'&&event.target?.tagName==='BUTTON')return;
  const action={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'rotate',' ':'drop'}[event.key];
  if(action){event.preventDefault();if(!event.repeat||action!=='drop')control(action);}
 };
 const title=el('div',null,'arcade-console-title');
 title.append(el('span','CHROMA / ARCADE'),el('strong','TETRIS'));
 hud.append(scoreView.box,linesView.box,bestView.box);
 nextPanel.append(el('span','NEXT PIECE'),preview.canvas);
 side.append(hud,nextPanel,status,button('New game',reset),pause);
 well.append(canvas,modal.layer);
 layout.append(well,side);
 for(const [label,k,description] of [['←','left','Move left'],['→','right','Move right'],['↻','rotate','Rotate piece'],['↓','down','Soft drop'],['Drop','drop','Hard drop']]){
  const btn=button(label,()=>control(k));btn.setAttribute('aria-label',description);controls.append(btn);
 }
 shell.append(title,layout,controls,el('p','Arrow keys to move / rotate · Space to drop · P to pause','apps-hint'));
 area.append(shell);reset();
 window.addEventListener('keydown',key);
 timer=setInterval(()=>{if(!done&&!paused&&!inactive(area)){move(0,1);render();}},650);
 return ()=>{clearInterval(timer);clearTimeout(flashTimer);window.removeEventListener('keydown',key);};
}

export function stackOverlap(top,x) {
 const left=Math.max(top.x,x),right=Math.min(top.x+top.w,x+top.w);
 return right>left?{x:left,w:right-left}:null;
}
export function playStack(area) {
 const shell=el('div',null,'arcade-console stack-console');
 const hud=el('div',null,'arcade-hud stack-hud'), well=el('div',null,'arcade-well stack-well');
 const {canvas,ctx}=canvasBoard(480,500,'apps-stack','Stack tower');
 const scoreView=metric('Height'),bestView=metric('Best'),streakView=metric('Perfect');
 const best=bestScore('chroma.arcade.stack.best');
 const status=el('p','Align the next block','arcade-feedback');
 const controls=el('div',null,'arcade-controls');
 const title=el('div',null,'arcade-console-title');
 title.append(el('span','CHROMA / ARCADE'),el('strong','STACK'));
 hud.append(scoreView.box,bestView.box,streakView.box);
 let blocks,x,dir,done,score,streak,raf,last=0,camera,fragments,flash=0;
 const width=420, step=29, base=447, depth=16, margin=22;
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const modal=overlay('Tower complete','Try again.','Play again',reset);
 function hue(index){return (190+index*12)%360;}
 function polygon(points,fill){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();
 }
 function slab(b,y,index,alpha=1){
  const left=b.x+margin,right=left+b.w,h=step-3,c=hue(index);
  ctx.save();ctx.globalAlpha=alpha;
  const front=ctx.createLinearGradient(0,y,0,y+h);
  front.addColorStop(0,'hsl('+c+' 65% 53%)');front.addColorStop(1,'hsl('+c+' 66% 37%)');
  polygon([[left,y],[right,y],[right,y+h],[left,y+h]],front);
  polygon([[right,y],[right+depth,y-depth*.65],[right+depth,y+h-depth*.65],[right,y+h]],'hsl('+c+' 57% 29%)');
  polygon([[left,y],[left+depth,y-depth*.65],[right+depth,y-depth*.65],[right,y]],'hsl('+c+' 78% 71%)');
  ctx.fillStyle='#ffffff3d';ctx.fillRect(left,y,Math.max(0,b.w),1);
  ctx.restore();
 }
 function reset(){
  blocks=[{x:110,w:200}];x=0;dir=1;done=false;score=streak=0;last=0;camera=0;fragments=[];flash=0;
  modal.hide();status.textContent='Align the next block';updateHud();draw();
 }
 function updateHud(){scoreView.set(score);best.update(score);bestView.set(best.value);streakView.set(streak);}
 function drop(){
  if(inactive(area))return;
  if(done){reset();return;}
  const top=blocks.at(-1), overlap=stackOverlap(top,x);
  const perfect=Math.abs(top.x-x)<1;
  const y=base-blocks.length*step;
  if(!overlap){
   fragments.push({x,w:top.w,y,velocity:0,index:blocks.length,age:0});done=true;
   status.textContent='Tower missed';modal.show('Game over','You stacked '+score+' blocks.','Play again');return;
  }
  if(perfect){
   blocks.push(overlap);streak++;flash=reduce?0:1;status.textContent='Perfect placement!';
  }else{
   if(x<overlap.x)fragments.push({x,w:overlap.x-x,y,velocity:0,index:blocks.length,age:0});
   if(x+top.w>overlap.x+overlap.w)fragments.push({x:overlap.x+overlap.w,w:x+top.w-overlap.x-overlap.w,y,velocity:0,index:blocks.length,age:0});
   blocks.push(overlap);streak=0;status.textContent='Keep it steady';
  }
  score++;x=0;dir=1;updateHud();
 }
 function draw(){
  const sky=ctx.createLinearGradient(0,0,0,500);
  sky.addColorStop(0,'#101b32');sky.addColorStop(.65,'#222f48');sky.addColorStop(1,'#33475b');
  ctx.fillStyle=sky;ctx.fillRect(0,0,480,500);
  const glow=ctx.createRadialGradient(240,235,20,240,235,260);
  glow.addColorStop(0,'#8dc9f326');glow.addColorStop(1,'#8dc9f300');
  ctx.fillStyle=glow;ctx.fillRect(0,0,480,500);
  ctx.strokeStyle='#ffffff0b';ctx.lineWidth=1;ctx.beginPath();
  for(let i=0;i<8;i++){const y=55+i*59;ctx.moveTo(0,y);ctx.lineTo(480,y);}
  for(let i=0;i<7;i++){const px=30+i*70;ctx.moveTo(px,0);ctx.lineTo(px,500);}ctx.stroke();
  if(camera<55){
   ctx.fillStyle='#07111e66';ctx.beginPath();ctx.ellipse(240,base+step+camera,135,15,0,0,Math.PI*2);ctx.fill();
  }
  const start=Math.max(0,Math.floor((base+camera-510)/step));
  for(let i=start;i<blocks.length;i++){const y=base-i*step+camera;if(y>-40&&y<540)slab(blocks[i],y,i);}
  for(const f of fragments)if(f.w>0)slab(f,f.y+camera,f.index,Math.max(0,1-f.age/850));
  if(!done){
   const top=blocks.at(-1),y=base-blocks.length*step+camera;
   ctx.strokeStyle='#c8f3ff66';ctx.setLineDash([4,5]);ctx.strokeRect(top.x+margin,y,top.w,step-3);ctx.setLineDash([]);
   slab({x,w:top.w},y,blocks.length);
  }
  if(flash>0){ctx.fillStyle='rgba(173,255,220,'+(flash*.12)+')';ctx.fillRect(0,0,480,500);}
 }
 function frame(t){
  if(!area.isConnected)return;
  const delta=Math.min(35,t-(last||t));last=t;
  if(!inactive(area)){
   const target=Math.max(0,(blocks.length-11)*step);
   camera=reduce?target:camera+(target-camera)*Math.min(1,delta*.012);
   if(!done){
    const top=blocks.at(-1);
    x+=dir*delta*(.17+score*.012);
    if(x<0||x+top.w>width){dir=-dir;x=Math.max(0,Math.min(width-top.w,x));}
   }
   for(const f of fragments){f.age+=delta;f.velocity+=delta*.0016;f.y+=f.velocity*delta;}
   fragments=fragments.filter(f=>f.age<850);
   flash=Math.max(0,flash-delta/300);
   draw();
  }
  raf=requestAnimationFrame(frame);
 }
 const key=event=>{
  if(event.code==='Space'&&!event.repeat&&!inactive(area)&&!inputTarget(event)&&event.target?.tagName!=='BUTTON'){
   event.preventDefault();drop();
  }
 };
 const dropButton=button('Drop block',drop,'apps-button arcade-primary');
 controls.append(dropButton,button('New round',reset));
 well.append(canvas,modal.layer);
 shell.append(title,hud,well,status,controls,el('p','Click or tap the tower · Space to place a block','apps-hint'));
 area.append(shell);canvas.onclick=drop;
 window.addEventListener('keydown',key);reset();raf=requestAnimationFrame(frame);
 return ()=>{cancelAnimationFrame(raf);window.removeEventListener('keydown',key);canvas.onclick=null;};
}
