export const privacyKey=id=>'chroma.privacy.cover.'+String(id);
export function readPrivacy(storage,id){try{return storage.getItem(privacyKey(id))==='on';}catch{return false;}}
export function savePrivacy(storage,id,enabled){try{storage.setItem(privacyKey(id),enabled?'on':'off');return true;}catch{return false;}}
export function resolvePrivacy(mode,policy){return mode==='on'||mode!=='off'&&policy?.enabled===true;}
export function resolveDefaultArtwork(gallery){return gallery?.images?.find(x=>x.id===gallery.selected)?.url||null;}
export function resolveArtwork(gallery){return gallery?.personal?.url||resolveDefaultArtwork(gallery);}
export function shouldCover({enabled,hidden,focused,frameFocused=false}){
 return Boolean(enabled&&(hidden||(!focused&&!frameFocused)));
}
export function createPrivacyCover(root,doc=document,win=window){
 const cover=doc.createElement('section');
 cover.className='privacy-cover';cover.hidden=true;cover.setAttribute('aria-label','Chroma privacy screen');
 const mark=doc.createElement('div');mark.className='privacy-mark';mark.textContent='Chroma';
 const symbol=doc.createElement('div');symbol.className='privacy-symbol';symbol.setAttribute('aria-hidden','true');symbol.textContent='◈';
 const heading=doc.createElement('h1');heading.textContent='Privacy screen';
 const description=doc.createElement('p');description.textContent='Your session is still open. Click or tap to return to Chroma.';
 const artwork=doc.createElement('img');artwork.className='privacy-artwork';artwork.alt='';artwork.hidden=true;
 const inner=doc.createElement('div');inner.className='privacy-cover-inner';inner.append(symbol,mark,heading,description);const resume=doc.createElement('button');resume.type='button';resume.className='privacy-resume';resume.textContent='Return to Chroma';cover.append(artwork,inner,resume);doc.body.append(cover);
 let enabled=false,locked=true,covered=false,timer,imageVersion=0,currentArtwork=undefined,currentFallback=null;
 root.inert=true;
 function paint(next){covered=next;cover.hidden=!next;root.inert=locked||covered;}
 function showArtwork(ready){artwork.hidden=!ready;inner.hidden=ready;}
 const update=()=>{
  paint(shouldCover({enabled:enabled&&!locked,hidden:doc.hidden,focused:doc.hasFocus(),frameFocused:doc.activeElement?.tagName==='IFRAME'&&!doc.hidden}));
 };
 const onBlur=()=>{clearTimeout(timer);timer=setTimeout(update,60);};
 const onFocus=()=>{clearTimeout(timer);update();};
 // Some embedded browsers do not dispatch a matching focus event after the
 // cover appears. A real user gesture in a visible document can dismiss it.
 const reveal=e=>{if(e.isTrusted&&!doc.hidden&&!locked){clearTimeout(timer);paint(false);}};
 cover.addEventListener('click',reveal);
 win.addEventListener('blur',onBlur);win.addEventListener('focus',onFocus);doc.addEventListener('visibilitychange',onFocus);
 return {setLocked(value){locked=Boolean(value);update();},setEnabled(value){enabled=Boolean(value);update();},setImage(url,fallback=null){if(url===currentArtwork&&fallback===currentFallback)return;currentArtwork=url;currentFallback=fallback;const version=++imageVersion;showArtwork(false);artwork.onload=null;artwork.onerror=null;artwork.removeAttribute('src');if(typeof url==='string'&&/^\/api\/privacy\/(?:personal\/)?image\/[a-f0-9]{24}$/.test(url)){artwork.onload=()=>{if(version===imageVersion)showArtwork(true);};artwork.onerror=()=>{if(version===imageVersion){currentArtwork=undefined;showArtwork(false);if(fallback&&fallback!==url&&/^\/api\/privacy\/image\/[a-f0-9]{24}$/.test(fallback)){artwork.onerror=()=>showArtwork(false);artwork.src=fallback;}}};artwork.src=url;}}};
}
