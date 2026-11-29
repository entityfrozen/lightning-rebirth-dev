import { randomBytes } from 'node:crypto';
import { parse, parseFragment, serialize } from 'parse5';
import {targetURL,decodeURL,gatewayURL} from './browser-address.js';
import {guardedLookup,readLimited,upstream} from './browser-transport.js';
import {clientRuntime} from './browser-runtime.js';
export {validPublicIp,targetURL,encodeURL,decodeURL,gatewayURL} from './browser-address.js';
export {guardedLookup};

// Celestial's own HTTP document gateway. No Scramjet, Wisp, UV or BareMux.
// The sandboxed document has an opaque origin, never the application's origin.
const PREFIX='/browse/u/';
const grants=new Map();
const MAX_DOCUMENT=5*1024*1024;
const MAX_BODY=1024*1024;
const MIME_HTML=/\btext\/html\b|\bapplication\/xhtml\+xml\b/i;
const MIME_CSS=/\btext\/css\b/i;
const attributes=new Set(['href','src','action','formaction','poster','data','background','cite','xlink:href','manifest']);
const getAttr=(node,name)=>node.attrs?.find(attr=>attr.name===name)?.value;
const setAttr=(node,name,value)=>{
  if(!node.attrs)node.attrs=[];
  const attr=node.attrs.find(item=>item.name===name);
  if(attr)attr.value=value;
  else node.attrs.push({name,value});
};
const removeAttr=(node,name)=>{
  if(node.attrs)node.attrs=node.attrs.filter(a=>a.name!==name);
};

export function createGrant(owner){
  if(!owner)throw Error('Authentication required');
  const now=Date.now();
  if(grants.size>500){
    for(const [key,value] of grants)if(value.expires<now)grants.delete(key);
  }
  // Bound both grant lifetime and map growth; a signed-in client must not
  // accumulate unbounded server-side sessions by requesting new tokens.
  if(grants.size>=512){
    for(const [id,grant] of grants){
      if(grant.expires<now)grants.delete(id);
    }
    while(grants.size>=512)grants.delete(grants.keys().next().value);
  }
  const key=randomBytes(24).toString('base64url');
  grants.set(key,{owner,expires:now+25*60*1000,requests:0});
  return key;
}
function useGrant(key){
  const entry=grants.get(key);
  if(!entry||entry.expires<Date.now()){
    grants.delete(key);return false;
  }
  if(++entry.requests>1800)return false;
  return true;
}
function safeAsset(value,base,key){
  const raw=String(value||'').trim();
  if(!raw||raw.startsWith('#')||/^(?:data|blob|javascript|mailto|tel):/i.test(raw))return value;
  try{return gatewayURL(raw,base,key)}
  catch{return '#';}
}
export function rewriteCSS(source,base,key){
  return String(source).replace(/url\(\s*(["']?)(.*?)\1\s*\)/gi,
    (_match,quote,value)=>'url('+quote+safeAsset(value,base,key)+quote+')')
    .replace(/@import\s+(["'])(.*?)\1/gi,
      (_match,quote,value)=>'@import '+quote+safeAsset(value,base,key)+quote);
}
function walk(node,base,key){
  if(node.tagName==='meta'&&/content-security-policy/i.test(getAttr(node,'http-equiv')||'')){
    removeAttr(node,'http-equiv');removeAttr(node,'content');
  }
  if(node.attrs){
    for(const attr of node.attrs){
      if(attributes.has(attr.name))attr.value=safeAsset(attr.value,base,key);
      else if(attr.name==='srcset'||attr.name==='imagesrcset'){
        attr.value=attr.value.split(',').map(part=>{
          const match=part.trim().match(/^(\S+)([\s\S]*)$/);
          return match?safeAsset(match[1],base,key)+match[2]:part;
        }).join(', ');
      }else if(attr.name==='style')attr.value=rewriteCSS(attr.value,base,key);
    }
    // Integrity hashes were calculated for the original URL/body.
    removeAttr(node,'integrity');
    removeAttr(node,'crossorigin');
  }
  if(node.tagName==='style'){
    for(const child of node.childNodes||[])if(child.nodeName==='#text'){
      child.value=rewriteCSS(child.value,base,key);
    }
  }
  if(node.tagName==='meta'&&/refresh/i.test(getAttr(node,'http-equiv')||'')){
    const value=getAttr(node,'content')||'';
    setAttr(node,'content',value.replace(/url\s*=\s*(['"]?)([^'";]+)\1/i,
      (_,q,url)=>'url='+q+safeAsset(url,base,key)+q));
  }
  for(const child of node.childNodes||[])walk(child,base,key);
  if(node.content)walk(node.content,base,key);
}
export function rewriteHTML(html,base,key){
  const doc=parse(String(html));
  const htmlNode=doc.childNodes.find(node=>node.tagName==='html');
  const head=htmlNode?.childNodes?.find(node=>node.tagName==='head');
  // Resolve the first valid HTML base before rewriting any relative resource.
  const baseElement=head?.childNodes?.find(node=>node.tagName==='base'&&getAttr(node,'href'));
  let resourceBase=base;
  if(baseElement){try{resourceBase=targetURL(getAttr(baseElement,'href'),base).href}catch{}removeAttr(baseElement,'href')}
  walk(doc,resourceBase,key);
  if(head){
    const script='<script src="/browse/client.js?key='+encodeURIComponent(key)+
      '&base='+encodeURIComponent(Buffer.from(resourceBase).toString('base64url'))+
      '&document='+encodeURIComponent(Buffer.from(base).toString('base64url'))+'"></script>';
    const nodes=parseFragment(script).childNodes;
    head.childNodes.unshift(...nodes);
    for(const node of nodes)node.parentNode=head;
  }
  return serialize(doc);
}
function decodeText(data,type){
  const charset=type.match(/charset\s*=\s*["']?([^\s;"']+)/i)?.[1]||'utf-8';
  try{return new TextDecoder(charset).decode(data)}catch{return data.toString('utf8')}
}
function responseHeaders(type){
  return {
    'Content-Type':type,
    'Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff',
    // Boba uses COEP: credentialless. Sandbox documents must carry their own
    // compatible embedder policy or Chrome blocks the entire iframe.
    'Cross-Origin-Embedder-Policy':'credentialless',
    'Cross-Origin-Resource-Policy':'cross-origin',
    'Access-Control-Allow-Origin':'*',
    'Access-Control-Allow-Headers':'content-type, accept',
    'Access-Control-Allow-Methods':'GET, HEAD, POST, OPTIONS',
    // Apply to every response, including active SVG/XML documents opened directly.
    'Content-Security-Policy':'sandbox allow-scripts allow-forms allow-popups allow-downloads'
  };
}
function outputError(res,code,message){
  const safe=String(message||'Unknown connection failure').replace(/[<>&"'`]/g,'');
  const html='<!doctype html><html><head><title>Browser connection failed</title></head>'+
    '<body style="font-family:system-ui;padding:36px;background:#10151d;color:#f4f7ff">'+
    '<h2>Could not open this page</h2><p>'+safe+'</p><script>'+
    'parent.postMessage({type:"celestial:browse",state:"error",message:document.body.textContent},"*")'+
    '</script></body></html>';
  res.writeHead(code,{
    ...responseHeaders('text/html; charset=utf-8'),
    'Content-Security-Policy':'sandbox allow-scripts allow-forms allow-popups allow-downloads'
  });res.end(html);
}
export async function handleBrowse(req,res,pathname,search){
  if(pathname==='/browse/client.js'){
    if(!useGrant(search.get('key'))){outputError(res,401,'Browser session expired');return true;}
    try{
      const base=decodeURL(search.get('base')).href;
      const documentURL=decodeURL(search.get('document')||search.get('base')).href;
      res.writeHead(200,responseHeaders('text/javascript; charset=utf-8'));
      res.end(clientRuntime(search.get('key'),base,documentURL));
    }catch{outputError(res,400,'Invalid document context');}
    return true;
  }
  if(!pathname.startsWith(PREFIX))return false;
  if(req.method==='OPTIONS'){
    res.writeHead(204,responseHeaders('text/plain'));res.end();return true;
  }
  if(!useGrant(search.get('key'))){
    outputError(res,401,'Browser session expired. Open a new tab.');return true;
  }
  if(!['GET','HEAD','POST'].includes(req.method)){
    outputError(res,405,'Method not allowed');return true;
  }
  try{
    const url=decodeURL(pathname.slice(PREFIX.length));
    let body=null;
    if(req.method==='POST')body=await readLimited(req,MAX_BODY);
    const reply=await upstream(url,req,body);
    let data=reply.data;
    let type=reply.type;
    if(req.method!=='HEAD'&&MIME_HTML.test(reply.type)){
      if(data.length>MAX_DOCUMENT)throw Error('HTML document too large');
      data=Buffer.from(rewriteHTML(decodeText(data,reply.type),reply.base,search.get('key')));
      type='text/html; charset=utf-8';
    }else if(req.method!=='HEAD'&&MIME_CSS.test(reply.type)){
      data=Buffer.from(rewriteCSS(decodeText(data,reply.type),reply.base,search.get('key')));
      type='text/css; charset=utf-8';
    }
    const headers=responseHeaders(type);
    if(!MIME_HTML.test(type)&&!MIME_CSS.test(type)){
      if(reply.range)headers['Content-Range']=reply.range;
      if(reply.acceptRanges)headers['Accept-Ranges']=reply.acceptRanges;
    }
    if(MIME_HTML.test(reply.type)){
      // Defense in depth: directly opening the URL in a top-level tab must
      // NOT give third-party scripts the application's first-party origin.
      headers['Content-Security-Policy']='sandbox allow-scripts allow-forms allow-popups allow-downloads';
    }
    res.writeHead(reply.code,headers);
    res.end(req.method==='HEAD'?undefined:data);
  }catch(error){
    outputError(res,502,error?.message||'Remote site unavailable');
  }
  return true;
}
