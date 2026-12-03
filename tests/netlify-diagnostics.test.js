import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {probeTls,createDiagnostics} from '../netlify/server/diagnostics.mjs';
test('TLS probe pins the fixed public host and verifies its certificate',async()=>{
 let closed=false;
 const result=await probeTls({resolve:async host=>{assert.equal(host,'example.com');return '93.184.216.34';},open:opts=>{
  assert.deepEqual(opts,{host:'93.184.216.34',port:443,servername:'example.com',rejectUnauthorized:true});
  const socket=new EventEmitter();socket.authorized=true;socket.destroy=()=>{closed=true;};
  queueMicrotask(()=>socket.emit('secureConnect'));return socket;
 }});
 assert.deepEqual(result,{dns:true,tls:true});assert.equal(closed,true);
});
test('diagnostics cache one fixed probe and never report success on failed bridge',async()=>{
 let calls=0;
 const run=createDiagnostics(async()=>{calls++;throw Error('no bridge');},async()=>({dns:true,tls:false}));
 const [a,b]=await Promise.all([run(),run()]);
 assert.deepEqual(a,{bridge:false,publicDns:true,verifiedTls:false});assert.deepEqual(a,b);assert.deepEqual(await run(),a);assert.equal(calls,1);
});
