import test from 'node:test';
import assert from 'node:assert/strict';
import {wasmAsync,probeWasm,probeJSPI,probeWorker,probeWebGL} from '../public/webplay-probe.js';
test('local Wasm module really executes and async module has valid bytecode',async()=>{assert.equal(await probeWasm(WebAssembly),'Executed');const {instance}=await WebAssembly.instantiate(wasmAsync,{env:{wait:()=>42}});assert.equal(instance.exports.run(),42);});
test('missing capabilities report unavailable instead of eligibility',async()=>{assert.equal(await probeWasm({}),'Unavailable');assert.equal(await probeJSPI({}),'Unavailable');assert.equal(await probeWorker({}),'Unavailable');assert.equal(probeWebGL({createElement:()=>({getContext:()=>null})}),'Unavailable');});
test('local worker test terminates after receiving a response',async()=>{let stopped=false;class MockWorker{postMessage(value){this.onmessage({data:value*2});}terminate(){stopped=true;}}assert.equal(await probeWorker({Worker:MockWorker,setTimeout:(fn,ms)=>setTimeout(fn,ms),clearTimeout:id=>clearTimeout(id)}),'Executed');assert.equal(stopped,true);});
