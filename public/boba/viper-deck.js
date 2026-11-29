import './viper-deck.css';

export function deckOrder(ids, active) {
  const index = Math.max(0, ids.indexOf(active));
  return ids.slice(index).concat(ids.slice(0,index));
}

export function mountDeck(dock, items, navigate) {
  document.documentElement.classList.add('viper-deck-layout');
  const cards = [...dock.querySelectorAll('.dk')];
  const brand = document.createElement('div');
  brand.className = 'deck-brand';
  brand.innerHTML = '<img src="/assets/viper-snake.svg" alt=""><span>Viper</span>';
  const controls = document.createElement('div');
  controls.className = 'deck-controls';
  controls.innerHTML = '<button type="button" class="deck-prev" aria-label="Previous app" title="Previous app">‹</button><span class="deck-index" aria-live="polite"></span><button type="button" class="deck-next" aria-label="Next app" title="Next app">›</button>';
  const stack = document.createElement('div');
  stack.className = 'deck-stack';
  const hint = document.createElement('span');
  hint.className = 'deck-hint';
  hint.textContent = 'Scroll to switch';
  for (const [index,card] of cards.entries()) {
    card.classList.add('deck-card');
    const number = document.createElement('span');
    number.className = 'deck-number';
    number.textContent = String(index+1).padStart(2,'0');
    number.setAttribute('aria-hidden','true');
    card.append(number);
    stack.append(card);
  }
  dock.replaceChildren(brand,stack,controls,hint);
  let current = items[0][0];
  const available = () => items.filter((_,i)=>!cards[i].hidden).map(item=>item[0]);
  const cardFor = id => cards[items.findIndex(item=>item[0]===id)];
  function sync(id=current) {
    current = id;
    const ids = available();
    const order = deckOrder(ids,current);
    for (const [index,card] of cards.entries()) {
      const depth = order.indexOf(items[index][0]);
      const visible = depth>=0 && depth<3;
      card.dataset.depth = visible ? String(depth) : 'off';
      card.tabIndex = visible ? 0 : -1;
      card.setAttribute('aria-hidden',String(!visible));
    }
    const index = ids.indexOf(current);
    controls.querySelector('.deck-index').textContent = index<0 ? '—' :
      String(index+1).padStart(2,'0')+' / '+String(ids.length).padStart(2,'0');
    controls.querySelectorAll('button').forEach(button=>button.disabled=ids.length<2);
  }
  function step(delta, focus=false) {
    const ids = available();
    if (ids.length<2) return;
    const i = Math.max(0,ids.indexOf(current));
    const next = ids[(i+delta+ids.length)%ids.length];
    navigate(next);
    if (focus) cardFor(next)?.focus({preventScroll:true});
  }
  controls.querySelector('.deck-prev').onclick=()=>step(-1);
  controls.querySelector('.deck-next').onclick=()=>step(1);
  let accumulated=0, lastStep=-Infinity, lastWheel=0;
  dock.addEventListener('wheel',event=>{
    if (event.ctrlKey || event.metaKey || !available().length) return;
    event.preventDefault();
    const now=performance.now();
    if (now-lastWheel>180) accumulated=0;
    lastWheel=now;
    const delta=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;
    accumulated += delta*(event.deltaMode===1?16:event.deltaMode===2?120:1);
    if (Math.abs(accumulated)>=42 && now-lastStep>260) {
      step(Math.sign(accumulated));
      accumulated=0;lastStep=now;
    }
  },{passive:false});
  dock.addEventListener('keydown',event=>{
    const delta = ['ArrowUp','ArrowLeft'].includes(event.key) ? -1 :
      ['ArrowDown','ArrowRight'].includes(event.key) ? 1 : 0;
    if (!delta) return;
    event.preventDefault();step(delta,true);
  });
  let touch=null;
  stack.addEventListener('touchstart',event=>{
    const p=event.changedTouches[0];touch={x:p.clientX,y:p.clientY};
  },{passive:true});
  stack.addEventListener('touchend',event=>{
    if (!touch) return;
    const p=event.changedTouches[0],x=p.clientX-touch.x,y=p.clientY-touch.y;
    touch=null;
    const d=Math.abs(x)>Math.abs(y)?x:y;
    if (Math.abs(d)>34) {event.preventDefault();step(d<0?1:-1);}
  },{passive:false});
  stack.addEventListener('touchcancel',()=>{touch=null;});
  sync();
  return {sync};
}
