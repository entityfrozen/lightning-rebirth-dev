import test from 'node:test';
import assert from 'node:assert/strict';
import {startQuad,valid,quadMove,quadTargets,quadResign} from '../public/quad-rules.js';
test('cross board has 160 squares and 64 pieces',()=>{
 const state=startQuad();
 assert.equal(state.board.filter(Boolean).length,64);
 assert.equal(Array.from({length:196},(_,i)=>valid(Math.floor(i/14),i%14)).filter(Boolean).length,160);
 assert.deepEqual(state.board[13*14+7],{p:0,t:'k'});
 assert.deepEqual(state.board[7*14],{p:1,t:'k'});
 assert.deepEqual(state.board[6*14+13],{p:3,t:'k'});
 assert.deepEqual(state.board[6],{p:2,t:'k'});
});
test('pawn movement, turn order and immutable board',()=>{
 const state=startQuad(),from=12*14+3,to=10*14+3;
 assert.ok(quadTargets(state,from).includes(to));
 assert.equal(quadMove(state,{from:17,to:45}),null);
 const next=quadMove(state,{from,to});
 assert.equal(next.turn,1);assert.equal(state.board[from].t,'p');assert.equal(next.board[from],null);
});
test('promotion, elimination and teams',()=>{
 let state=startQuad('teams');
 state=quadResign(state,1);state=quadResign(state,3);
 assert.deepEqual(state.winner,[0,2]);
 const custom=startQuad('ffa','remove');custom.board.fill(null);
 custom.board[7*14+5]={p:0,t:'p'};custom.board[6*14+5]=null;
 custom.board[0*14+7]={p:2,t:'k'};custom.board[5*14]={p:1,t:'k'};custom.board[5*14+13]={p:3,t:'k'};
 const next=quadMove(custom,{from:7*14+5,to:6*14+5,promotion:'n'});
 assert.equal(next.board[6*14+5].t,'n');
});
test('sliding pieces cannot move through holes or friendly pieces',()=>{
 const state=startQuad('teams');state.board.fill(null);
 state.board[3*14+3]={p:0,t:'r'};state.board[3*14+5]={p:2,t:'p'};
 assert.ok(!quadTargets(state,3*14+3).includes(3*14+5));
 assert.ok(!quadTargets(state,3*14+3).includes(3*14+6));
 assert.ok(!quadTargets(state,3*14+3).includes(2*14+2));
});
