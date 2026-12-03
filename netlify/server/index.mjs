import {createServer} from 'node:http';
import {WebSocketServer} from 'ws';
import {createWispSession} from '../../cloudflare/interstellar-wisp.js';
import {APP_ORIGIN,NETLIFY_BROWSER_ORIGIN,allowedHost} from '../../public/browser-policy.js';
import {connectPublic} from './public-socket.mjs';

const secret=process.env.CHROMA_BROWSER_BRIDGE_SECRET;
const configured=/^[A-Za-z0-9_-]{43,128}$/.test(secret||'');
const maxConnections=20;
const sockets=new WebSocketServer({noServer:true,maxPayload:1024*1024,perMessageDeflate:false});
let pending=0;

const server=createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Type','application/json');
 if(req.method==='GET'&&req.url==='/api/health'){
  res.end(JSON.stringify({ok:true,mode:'browser-staging',bridgeConfigured:configured}));
 }else{
  res.writeHead(404);
  res.end(JSON.stringify({error:'Not found'}));
 }
});

function deny(socket,status,message){
 if(!socket.destroyed)socket.end('HTTP/1.1 '+status+' '+message+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
}
async function validateTicket(ticket){
 if(!configured)return false;
 const response=await fetch(APP_ORIGIN+'/api/browser/consume',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret},
  body:JSON.stringify({ticket})
 });
 return response.status===200&&(await response.json()).ok===true;
}
server.on('upgrade',async(req,socket,head)=>{
 socket.on('error',()=>socket.destroy());
 const ticket=/^\/wisp\/([A-Za-z0-9_-]{43})\/$/.exec(req.url||'')?.[1];
 if(!ticket||req.headers.origin!==NETLIFY_BROWSER_ORIGIN)return deny(socket,403,'Forbidden');
 if(!configured)return deny(socket,503,'Service Unavailable');
 if(pending+sockets.clients.size>=maxConnections)return deny(socket,503,'Service Unavailable');
 pending++;
 try{
  if(!await validateTicket(ticket))return deny(socket,401,'Unauthorized');
  if(socket.destroyed)return;
  sockets.handleUpgrade(req,socket,head,ws=>{
   ws.binaryType='arraybuffer';
   createWispSession(ws,{connect:connectPublic,isBlockedHost:host=>!allowedHost(host)});
  });
 }catch{
  deny(socket,503,'Service Unavailable');
 }finally{pending--;}
});

export default server;
