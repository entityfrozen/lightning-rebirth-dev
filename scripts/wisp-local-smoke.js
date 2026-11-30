import http from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {server as wisp} from '@mercuryworkshop/wisp-js/server';

// An ephemeral, local-only integration test. No externally reachable endpoint.
const marker='chroma-wisp-'+randomBytes(8).toString('hex');
const fixture=http.createServer((req,res)=>{
 if(req.method!=='GET'||req.url!=='/fixture'){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':'text/plain','Connection':'close'});
 res.end(marker);
});
const gateway=http.createServer((_req,res)=>{res.writeHead(404);res.end();});
const sockets=new Set();
for(const server of [fixture,gateway])server.on('connection',socket=>{
 sockets.add(socket);socket.once('close',()=>sockets.delete(socket));
});
const listen=async server=>{
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 return server.address().port;
};
let ws;
let timer;
try{
 const port=await listen(fixture);
 const options={
  hostname_whitelist:[/^127\.0\.0\.1$/],
  port_whitelist:[port],
  allow_direct_ip:true,
  allow_private_ips:false,
  allow_loopback_ips:true,
  allow_udp_streams:false,
  stream_limit_total:2,
  // 0.4.1 iterates an object in its per-host limiter; the exact IP/port
  // restriction and total stream limit still bound this local fixture.
  stream_limit_per_host:-1,
  parse_real_ip:false
 };
 for(const key of Object.keys(options))assert.ok(Object.hasOwn(wisp.options,key),'Unsupported Wisp option: '+key);
 Object.assign(wisp.options,options);
 const gatewayPort=await listen(gateway);
 const path='/fixture-'+randomBytes(16).toString('hex')+'/';
 gateway.on('upgrade',(req,socket,head)=>{
  if(req.url!==path||req.socket.remoteAddress!=='127.0.0.1'||req.headers.origin){socket.destroy();return;}
  wisp.routeRequest(req,socket,head);
 });
 ws=new WebSocket('ws://127.0.0.1:'+gatewayPort+path);
 ws.binaryType='arraybuffer';
 const packet=(type,id,body)=>{
  const header=Buffer.alloc(5);header[0]=type;header.writeUInt32LE(id,1);
  return Buffer.concat([header,body]);
 };
 const connect=(id,destinationPort)=>{
  const target=Buffer.alloc(3);target[0]=1;target.writeUInt16LE(destinationPort,1);
  ws.send(packet(1,id,Buffer.concat([target,Buffer.from('127.0.0.1')])));
 };
 const started=performance.now();
 await new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('Wisp fixture timed out')),8000);
  let sent=false,denied=false,body='';
  ws.addEventListener('error',()=>reject(Error('Local Wisp WebSocket failed')),{once:true});
  ws.addEventListener('close',()=>reject(Error('Wisp closed before fixture completed')),{once:true});
  ws.addEventListener('message',event=>{
   try{
    const data=Buffer.from(event.data);
    assert.ok(data.length>=5);
    const type=data[0],id=data.readUInt32LE(1);
    if(type===3&&id===0&&!sent){
     sent=true;
     connect(2,0); // Never an allowed fixture port.
    }else if(type===4&&id===2){
     assert.equal(data[5],0x48,'Non-fixture port must be denied by policy');
     if(!denied){
      denied=true;
      connect(1,port);
      ws.send(packet(2,1,Buffer.from('GET /fixture HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n')));
     }
    }else if(type===2&&id===1){
     body+=data.subarray(5).toString('utf8');
     assert.ok(body.length<65536,'Fixture response exceeded limit');
    }else if(type===4&&id===1&&!body.includes(marker)){
     throw Error('Fixture stream closed without response (reason '+data[5]+')');
    }
    if(denied&&body.includes(marker)){
     assert.match(body,/HTTP\/1\.1 200/);
     resolve();
    }
   }catch(error){reject(error);}
  });
 });
 console.log('Wisp local fixture passed: HTTP response and denied non-fixture port ('+Math.round(performance.now()-started)+' ms)');
}finally{
 clearTimeout(timer);
 ws?.close();
 for(const socket of sockets)socket.destroy();
 await Promise.all([fixture,gateway].map(server=>new Promise(resolve=>server.close(()=>resolve()))));
}
