import {BlockList,isIPv4,createConnection} from 'node:net';
import {lookup} from 'node:dns/promises';
import {Duplex} from 'node:stream';
import {allowedHost} from '../../public/browser-policy.js';

// Workers previously enforced network isolation. Do not rely on a new host
// to provide the same protection, and never resolve a hostname twice.
const reserved=new BlockList();
for(const [address,bits] of [
 ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
 ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
 ['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],
 ['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]
])reserved.addSubnet(address,bits,'ipv4');
export function isPublicIPv4(address){
 return isIPv4(address)&&!reserved.check(address,'ipv4');
}
export async function resolvePublic(hostname,resolve=lookup){
 if(!allowedHost(hostname))throw Error('Destination not allowed');
 const records=await resolve(hostname,{all:true,family:4});
 if(!records.length||records.some(record=>!isPublicIPv4(record.address)))throw Error('Destination not allowed');
 return records[0].address;
}
export function connectPublic({hostname,port}){
 if(!allowedHost(hostname)||![80,443].includes(port))throw Error('Destination not allowed');
 const socket=createConnection({
  host:hostname,port,family:4,autoSelectFamily:false,
  lookup(host,options,callback){
   resolvePublic(host).then(address=>{
    if(options.all)callback(null,[{address,family:4}]);
    else callback(null,address,4);
   },callback);
  }
 });
 const opened=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>socket.destroy(Error('Connection timeout')),10000);
  socket.once('connect',()=>{clearTimeout(timer);resolve();});
  socket.once('error',error=>{clearTimeout(timer);reject(error);});
 });
 socket.setTimeout(55000,()=>socket.destroy());
 const streams=Duplex.toWeb(socket);
 return {...streams,opened,close:()=>socket.destroy()};
}
