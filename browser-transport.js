import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import {gunzipSync,inflateSync,brotliDecompressSync} from 'node:zlib';
import {validPublicIp,targetURL} from './browser-address.js';

const MAX_ASSET=14*1024*1024;
const passHeaders=['accept','accept-language','range','content-type','if-none-match','if-modified-since'];

export function guardedLookup(hostname,options,callback){
  dns.lookup(hostname,{all:true},(error,addresses)=>{
    if(error||!addresses?.length)return callback(Error('DNS lookup failed'));
    if(addresses.some(row=>!validPublicIp(row.address)))return callback(Error('Private DNS answer blocked'));
    // Node's connection auto-selection asks custom lookup functions for
    // an array (options.all=true); returning a single string there causes
    // "Invalid IP address: undefined" on Node 20+.
    if(options?.all)callback(null,addresses);
    else callback(null,addresses[0].address,addresses[0].family);
  });
}
export async function readLimited(stream,limit){
  const parts=[];let size=0;
  for await(const chunk of stream){
    size+=chunk.length;
    if(size>limit)throw Error('Remote response exceeds size limit');
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}
export async function upstream(url,req,body,depth=0,deadline=Date.now()+22000){
  if(Date.now()>=deadline)throw Error('Remote navigation timed out');
  if(depth>6)throw Error('Too many redirects');
  const headers={'accept-encoding':'identity'};
  for(const name of passHeaders){
    if(req.headers[name]&&typeof req.headers[name]==='string')headers[name]=req.headers[name];
  }
  headers['user-agent']=String(req.headers['user-agent']||'CelestialBrowser/1.0').slice(0,400);
  const response=await new Promise((resolve,reject)=>{
    const library=url.protocol==='https:'?https:http;
    const remote=library.request(url,{
      method:req.method,headers,lookup:guardedLookup,timeout:14000,
      agent:false,maxHeaderSize:24576
    },resolve);
    const timer=setTimeout(()=>remote.destroy(Error('Remote request exceeded its deadline')),Math.max(1,deadline-Date.now()));
    remote.once('close',()=>clearTimeout(timer));
    remote.on('error',reject);
    remote.on('timeout',()=>remote.destroy(Error('Remote connection timed out')));
    if(body?.length)remote.end(body);
    else remote.end();
  });
  const code=response.statusCode||502;
  if(code>=300&&code<400&&response.headers.location){
    response.resume();
    const next=targetURL(response.headers.location,url);
    if([301,302,303].includes(code)&&req.method==='POST'){
      return upstream(next,{method:'GET',headers:req.headers},null,depth+1,deadline);
    }
    return upstream(next,req,body,depth+1,deadline);
  }
  const type=String(response.headers['content-type']||'application/octet-stream');
  const length=Number(response.headers['content-length']);
  if(req.method!=='HEAD'&&Number.isFinite(length)&&length>MAX_ASSET){response.destroy();throw Error('Remote response too large');}
  const data=await readLimited(response,MAX_ASSET);
  const encoding=String(response.headers['content-encoding']||'identity');
  let decoded=data;
  if(req.method==='HEAD')decoded=Buffer.alloc(0);
  else if(encoding==='gzip')decoded=gunzipSync(data,{maxOutputLength:MAX_ASSET});
  else if(encoding==='deflate')decoded=inflateSync(data,{maxOutputLength:MAX_ASSET});
  else if(encoding==='br')decoded=brotliDecompressSync(data,{maxOutputLength:MAX_ASSET});
  if(decoded.length>MAX_ASSET)throw Error('Remote response too large');
  return {code,type,data:decoded,base:url.href,range:response.headers['content-range'],acceptRanges:response.headers['accept-ranges']};
}
