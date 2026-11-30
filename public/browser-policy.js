// The first network transport is restricted to public, read-only destinations.
export const APP_ORIGIN='https://chroma-staging.perissological.workers.dev';
const suffix='-chroma-staging.perissological.workers.dev';
export function versionOrigin(id){
 if(!/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id||''))return null;
 return 'https://'+id.slice(0,8).toLowerCase()+suffix;
}
export function isBrowserOrigin(origin){
 try{const url=new URL(origin);return url.origin===origin&&url.protocol==='https:'&&/^[a-f0-9]{8}-chroma-staging\.perissological\.workers\.dev$/.test(url.hostname);}catch{return false;}
}
const pages=new Set(['example.com','example.org','www.example.org','www.google.com','google.com','www.youtube.com','youtube.com','m.youtube.com']);
const assets=new Set(['www.gstatic.com','ssl.gstatic.com','fonts.gstatic.com','fonts.googleapis.com','i.ytimg.com','s.ytimg.com','yt3.ggpht.com','lh3.googleusercontent.com','www.youtube-nocookie.com']);
export function publicAddress(raw,subresource=false){
 let url;try{url=new URL(raw);}catch{return null;}
 if(url.protocol!=='https:'||url.port||url.username||url.password||url.href.length>4000)return null;
 if(!pages.has(url.hostname)&&!(subresource&&assets.has(url.hostname)))return null;
 // No accounts, sign-in, uploads, user-specific API calls or arbitrary endpoints.
 if(['google.com','www.google.com'].includes(url.hostname)&&!/^\/(?:$|search(?:\/|$)|webhp$|images(?:\/|$)|logos\/|complete\/search$|gen_204$|client_204$|favicon\.ico$|textinputassistant\/|xjs\/|async\/|url$)/.test(url.pathname))return null;
 if(['www.youtube.com','youtube.com','m.youtube.com'].includes(url.hostname)&&!/^\/(?:$|results$|watch$|shorts\/|feed\/|@[^/]+(?:\/|$)|channel\/|c\/|user\/|s\/|yts\/|playlist$|favicon\.ico$|img\/|api\/stats\/)/.test(url.pathname))return null;
 return url;
}
