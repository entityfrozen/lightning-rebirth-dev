import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePoll} from '../cloudflare/chat-qol.js';
test('poll validation trims choices and enforces duration and limits',()=>{
 assert.deepEqual(parsePoll({options:[' A ','B'],hours:24}),{options:['A','B'],hours:24});
 for(const value of [{options:['A','a'],hours:24},{options:['A'],hours:24},{options:['A','B'],hours:0},{options:['A',''],hours:1},{options:['A','x'.repeat(81)],hours:1},{options:Array.from({length:11},(_,i)=>String(i)),hours:24}])assert.equal(parsePoll(value),null);
});
