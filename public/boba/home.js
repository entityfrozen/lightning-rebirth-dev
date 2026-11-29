import {mountViperShader} from './viper-shader.js';
import {esc,ico} from './common.js';

export function mountHome(root,user,navigate,openBrowser){
  root.innerHTML=`
    <main class="deck-home">
      <div class="deck-home-header">
        <span>Home</span>
        <time class="deck-date"></time>
      </div>
      <section class="deck-home-content">
        <time class="deck-clock"></time>
        <h1>Welcome back, ${esc(user.username)}.</h1>
        <form class="deck-search" role="search" data-search>
          <span aria-hidden="true">${ico('search')}</span>
          <input type="search" aria-label="Search the web or enter a URL"
            placeholder="Search or enter an address" autocomplete="off" spellcheck="false">
          <button type="submit" aria-label="Search">↗</button>
        </form>
        <button class="deck-browser-link" type="button">Open Browser <span aria-hidden="true">→</span></button>
      </section>
      <footer class="deck-home-bottom"><span>Ctrl + L <span class="deck-key-description">Address bar</span></span></footer>
    </main>`;
  const host=root.querySelector('.deck-home');
  mountViperShader(host);
  const clock=host.querySelector('.deck-clock');
  const date=host.querySelector('.deck-date');
  const timeFormat=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',hour12:false});
  const dateFormat=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'});
  function update(){
    const now=new Date();
    clock.textContent=timeFormat.format(now);
    clock.dateTime=now.toISOString();
    date.textContent=dateFormat.format(now);
    date.dateTime=now.toISOString();
  }
  update();
  const timer=setInterval(update,1000*15);
  root.addEventListener('celestial:unmount',()=>{
    clearInterval(timer);
    host.dispatchEvent(new Event('celestial:unmount'));
  },{once:true});
  root.querySelector('.deck-browser-link').onclick=()=>navigate('browser');
  root.querySelector('[data-search]').addEventListener('submit',event=>{
    event.preventDefault();
    const query=event.currentTarget.querySelector('input').value.trim();
    if(!query)return navigate('browser');
    const target=/^https?:\/\//i.test(query)?query:
      /^(?:localhost|(?:[a-z\d-]+\.)+[a-z]{2,})(?::\d+)?(?:\/\S*)?$/i.test(query)?'https://'+query:
      'https://www.google.com/search?q='+encodeURIComponent(query);
    if(openBrowser)openBrowser(target);
    else navigate('browser');
  });
}
