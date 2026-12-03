import {connect} from 'node:tls';
import {resolvePublic} from './public-socket.mjs';

// A fixed public endpoint, not a user-controlled proxy or diagnostic target.
const host='example.com';
export async function probeTls({resolve=resolvePublic,open=connect}={}){
 let timer,socket,stage='dns',finished=false;
 try{
  return await Promise.race([
   (async()=>{
    const ip=await resolve(host);
    if(finished)return {dns:true,tls:false};
    stage='tls';
    return await new Promise(resolve=>{
     socket=open({host:ip,port:443,servername:host,rejectUnauthorized:true});
     socket.once('secureConnect',()=>resolve({dns:true,tls:socket.authorized===true}));
     socket.once('error',()=>resolve({dns:true,tls:false}));
     socket.once('close',()=>resolve({dns:true,tls:false}));
    });
   })(),
   new Promise(resolve=>{timer=setTimeout(()=>resolve({dns:stage!=='dns',tls:false}),5000);})
  ]);
 }catch{return {dns:stage!=='dns',tls:false};}
 finally{finished=true;clearTimeout(timer);socket?.destroy();}
}
export function createDiagnostics(checkBridge,checkTls=probeTls,now=Date.now){
 let cached,pending,expires=0;
 return async()=>{
  if(cached&&now()<expires)return cached;
  if(pending)return pending;
  pending=(async()=>{
   const [bridge,network]=await Promise.all([checkBridge().catch(()=>false),checkTls().catch(()=>({dns:false,tls:false}))]);
   cached={bridge,publicDns:network.dns,verifiedTls:network.tls};
   expires=now()+60000;
   return cached;
  })().finally(()=>{pending=null;});
  return pending;
 };
}
