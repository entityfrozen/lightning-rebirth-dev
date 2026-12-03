import test from 'node:test';
import assert from 'node:assert/strict';
import {createWispSession} from '../cloudflare/interstellar-wisp.js';

const packet=(type,id,payload=[])=>{
 const bytes=new Uint8Array(5+payload.length);
 bytes[0]=type;
 new DataView(bytes.buffer).setUint32(1,id,true);
 bytes.set(payload,5);
 return bytes;
};
const credit=bytes=>new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(5,true);

test('Wisp replenishes available slots rather than a single incremental credit',async()=>{
 const events=new Map(),sent=[],written=[];
 let readController;
 const server={readyState:WebSocket.OPEN,send:bytes=>sent.push(bytes),addEventListener:(name,fn)=>events.set(name,fn),close:()=>events.get('close')?.()};
 const socket={opened:Promise.resolve(),readable:new ReadableStream({start(c){readController=c;}}),writable:new WritableStream({write(bytes){written.push([...bytes]);}}),close(){try{readController.close();}catch{}}};
 createWispSession(server,{connect:()=>socket,isBlockedHost:()=>false});
 try{
  const send=bytes=>events.get('message')({data:bytes});
  const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(credit(sent[0]),128);
  send(packet(1,7,[1,187,1,...new TextEncoder().encode('www.example.com')]));
  await flush();
  send(packet(2,7,[22,3,1]));
  await flush();
  assert.deepEqual(written,[[22,3,1]]);
  assert.equal(credit(sent.at(-1)),128);
 }finally{server.close();}
});
