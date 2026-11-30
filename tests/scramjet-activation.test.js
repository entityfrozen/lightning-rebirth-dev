import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForActivatedWorker} from '../public/browser-lab/lab.js';

function mock(state){
 const worker=Object.assign(new EventTarget(),{state});
 const registration=Object.assign(new EventTarget(),{active:worker,waiting:null,installing:null});
 const workers=Object.assign(new EventTarget(),{controller:worker,ready:Promise.resolve(registration)});
 return {worker,registration,workers};
}
test('ready can resolve while activation is still in progress',async()=>{
 const {worker,registration,workers}=mock('activating');
 let settled=false;
 const pending=waitForActivatedWorker(workers,registration,500).then(value=>{settled=true;return value;});
 await Promise.resolve();await Promise.resolve();
 assert.equal(settled,false);
 worker.state='activated';worker.dispatchEvent(new Event('statechange'));
 assert.equal(await pending,worker);
});
test('already activated worker returns immediately',async()=>{
 const {worker,registration,workers}=mock('activated');
 assert.equal(await waitForActivatedWorker(workers,registration,500),worker);
});
test('new controller is observed during installation',async()=>{
 const {worker,registration,workers}=mock('installing');
 registration.active=null;workers.controller=null;registration.installing=worker;
 const pending=waitForActivatedWorker(workers,registration,500);
 registration.installing=null;registration.active=worker;workers.controller=worker;
 worker.state='activated';workers.dispatchEvent(new Event('controllerchange'));
 assert.equal(await pending,worker);
});
test('activation timeout includes worker state',async()=>{
 const {registration,workers}=mock('activating');
 await assert.rejects(waitForActivatedWorker(workers,registration,5),/activation timed out \(activating\)/);
});
