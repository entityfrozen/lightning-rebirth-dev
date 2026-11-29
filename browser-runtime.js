// The client runs only inside an opaque sandbox. It reports untrusted
// presentation state to its parent; it never receives the app session cookie.
export function clientRuntime(key,base,documentURL){
  return '('+boot.toString()+')('+JSON.stringify({key,base,documentURL})+');';
}
function boot(config){
  const origin=location.origin==='null'?new URL(document.currentScript.src).origin:location.origin;
  function encode(value){
    const bytes=new TextEncoder().encode(value);
    let raw='';for(const byte of bytes)raw+=String.fromCharCode(byte);
    return btoa(raw).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function wrap(value){
    try{
      const raw=String(value);
      if(/^(data:|blob:|javascript:|mailto:|tel:|#)/i.test(raw))return raw;
      const candidate=new URL(raw,config.base);
      if(!/^https?:$/.test(candidate.protocol))return raw;
      const actual=new URL(raw,location.href);
      if(actual.origin===origin&&actual.pathname.startsWith('/browse/'))return actual.href;
      const fragment=candidate.hash;
      candidate.hash='';
      return origin+'/browse/u/'+encode(candidate.href)+'?key='+encodeURIComponent(config.key)+fragment;
    }catch{return value}
  }
  const nativeFetch=window.fetch.bind(window);
  window.fetch=function(input,init){
    if(input instanceof Request){
      const options={method:input.method,headers:input.headers,signal:input.signal,
        ...(input.method==='GET'||input.method==='HEAD'?{}:{body:input.body,duplex:'half'}),
        ...init,credentials:'omit'};
      return nativeFetch(wrap(input.url),options);
    }
    return nativeFetch(wrap(input),{...init,credentials:'omit'});
  };
  const open=XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open=function(method,url,...rest){return open.call(this,method,wrap(url),...rest)};
  function report(){
    const url=new URL(config.documentURL);
    url.hash=location.hash;
    try{parent.postMessage({type:'celestial:browse',state:'ready',title:document.title,url:url.href},'*')}catch{}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',report,{once:true});
  else report();
  window.addEventListener('hashchange',report);
}
