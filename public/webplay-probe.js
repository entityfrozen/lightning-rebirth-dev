// Tiny, local conformance checks. No requests to Roblox and no user data.
export const wasmAnswer=new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,3,2,1,0,7,7,1,3,114,117,110,0,0,10,6,1,4,0,65,42,11]);
// (module (import "env" "wait" (func $wait (result i32)))
// (func (export "run") (result i32) call $wait))
export const wasmAsync=new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,127,2,12,1,3,101,110,118,4,119,97,105,116,0,0,3,2,1,0,7,7,1,3,114,117,110,0,1,10,6,1,4,0,16,0,11]);
export async function probeWasm(wasm){
 if(!wasm?.instantiate)return 'Unavailable';
 try{const {instance}=await wasm.instantiate(wasmAnswer);return instance.exports.run()===42?'Executed':'Unexpected result';}catch{return 'Execution blocked or failed';}
}
export async function probeJSPI(wasm){
 if(typeof wasm?.promising!=='function'||typeof wasm?.Suspending!=='function')return 'Unavailable';
 try{const {instance}=await wasm.instantiate(wasmAsync,{env:{wait:new wasm.Suspending(async()=>42)}});return await wasm.promising(instance.exports.run)()===42?'Suspended and resumed':'Unexpected result';}catch{return 'Execution blocked or failed';}
}
export function probeWebGL(doc){
 let gl;
 try{const canvas=doc.createElement('canvas');canvas.width=canvas.height=2;gl=canvas.getContext('webgl2');if(!gl)return 'Unavailable';gl.clearColor(1,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);const pixel=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);return pixel[0]===255&&pixel[1]===0&&pixel[2]===0&&gl.getError()===gl.NO_ERROR?'Rendered and read back':'Render check failed';}catch{return 'Render check failed';}finally{try{gl?.getExtension('WEBGL_lose_context')?.loseContext();}catch{}}
}
export function probeWorker(env=globalThis){
 if(typeof env.Worker!=='function')return Promise.resolve('Unavailable');
 return new Promise(resolve=>{let worker,timer,done=false;const finish=result=>{if(done)return;done=true;env.clearTimeout(timer);worker?.terminate();resolve(result);};try{worker=new env.Worker('/assets/games/webplay-probe-worker.js');timer=env.setTimeout(()=>finish('Timed out'),3000);worker.onmessage=e=>finish(e.data===42?'Executed':'Unexpected result');worker.onerror=()=>finish('Worker blocked or failed');worker.postMessage(21);}catch{finish('Worker blocked or failed');}});
}
export async function runWebPlayProbe(env=globalThis){
 const wasm=env.WebAssembly;
 const [execution,jspi,worker]=await Promise.all([probeWasm(wasm),probeJSPI(wasm),probeWorker(env)]);
 return [['Wasm execution',execution],['JSPI async execution',jspi],['WebGL 2 render',probeWebGL(env.document)],['Dedicated worker',worker],['WebTransport API',typeof env.WebTransport==='function'?'Present (not connected)':'Unavailable'],['Shared memory isolation',env.crossOriginIsolated===true?'Isolated':'Not isolated'],['Pointer lock API',typeof env.document?.documentElement?.requestPointerLock==='function'?'Present (not requested)':'Unavailable']];
}
