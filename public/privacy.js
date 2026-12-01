export const privacyKey=id=>'chroma.privacy.cover.'+String(id);
export function readPrivacy(storage,id){try{return storage.getItem(privacyKey(id))==='on';}catch{return false;}}
export function savePrivacy(storage,id,enabled){try{storage.setItem(privacyKey(id),enabled?'on':'off');return true;}catch{return false;}}
export function resolvePrivacy(mode,policy){return mode==='on'||mode!=='off'&&policy?.enabled===true;}
export function resolveDefaultArtwork(gallery){return gallery?.images?.find(x=>x.id===gallery.selected)?.url||null;}
export function resolveArtwork(gallery){return gallery?.personal?.url||resolveDefaultArtwork(gallery);}
export function shouldCover({enabled,hidden,focused,frameFocused=false}){
 return Boolean(enabled&&(hidden||(!focused&&!frameFocused)));
}
export function createPrivacyCover(root){
 const cover=document.createElement('section');
 cover.className='privacy-cover';cover.hidden=true;cover.setAttribute('aria-label','Chroma privacy screen');
 const mark=document.createElement('div');mark.className='privacy-mark';mark.textContent='Chroma';
 const symbol=document.createElement('div');symbol.className='privacy-symbol';symbol.setAttribute('aria-hidden','true');symbol.textContent='◈';
 const heading=document.createElement('h1');heading.textContent='Privacy screen';
 const description=document.createElement('p');description.textContent='Your session is still open. Return to Chroma to continue.';
 const artwork=document.createElement('img');artwork.className='privacy-artwork';artwork.alt='';artwork.hidden=true;
 const inner=document.createElement('div');inner.className='privacy-cover-inner';inner.append(symbol,mark,heading,description);cover.append(artwork,inner);document.body.append(cover);
 let enabled=false,previousInert=false,covered=false,timer,imageVersion=0,currentArtwork=undefined,currentFallback=null;
 function showArtwork(ready){artwork.hidden=!ready;inner.hidden=ready;}
 const update=()=>{
  const next=shouldCover({enabled,hidden:document.hidden,focused:document.hasFocus(),frameFocused:document.activeElement?.tagName==='IFRAME'&&!document.hidden});
  if(next===covered)return;
  covered=next;cover.hidden=!next;
  if(next){previousInert=root.inert;root.inert=true;}else{root.inert=previousInert;}
 };
 const onBlur=()=>{clearTimeout(timer);timer=setTimeout(update,60);};
 const onFocus=()=>{clearTimeout(timer);update();};
 window.addEventListener('blur',onBlur);window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onFocus);
 return {setEnabled(value){enabled=Boolean(value);update();},setImage(url,fallback=null){if(url===currentArtwork&&fallback===currentFallback)return;currentArtwork=url;currentFallback=fallback;const version=++imageVersion;showArtwork(false);artwork.onload=null;artwork.onerror=null;artwork.removeAttribute('src');if(typeof url==='string'&&/^\/api\/privacy\/(?:personal\/)?image\/[a-f0-9]{24}$/.test(url)){artwork.onload=()=>{if(version===imageVersion)showArtwork(true);};artwork.onerror=()=>{if(version===imageVersion){currentArtwork=undefined;showArtwork(false);if(fallback&&fallback!==url&&/^\/api\/privacy\/image\/[a-f0-9]{24}$/.test(fallback)){artwork.onerror=()=>showArtwork(false);artwork.src=fallback;}}};artwork.src=url;}}};
}
