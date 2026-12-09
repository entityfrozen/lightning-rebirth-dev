import test from 'node:test';
import assert from 'node:assert/strict';
import {chessChaosAction} from '../cloudflare/rooms-v2.js';
import {applyGameMove} from '../cloudflare/games.js';
const admin={id:'a',role:'admin',username:'Owner'},other={id:'b',role:'user',username:'Member'};
const game={move:(state,move)=>{const next=applyGameMove('chess',{...state,turn:state.turn+1},move);return next&&{...next,turn:next.turn-1,winner:next.result?[next.result-1]:null};}};
const room=()=>({kind:'chess',seats:[{id:'a'},{id:'b'}],state:{moves:['e4'],turn:1,result:0,winner:null,chaos:{effect:null,serial:0}}});
test('owner powers require a seated admin in an active classic room',()=>{const row=room(),input={power:'size',square:'b1',scale:8};assert.equal(chessChaosAction(row,other,input,true,game).status,403);assert.equal(chessChaosAction({...row,state:{...row.state,chaos:null}},admin,input,true,game).state.chaos.effect.scale,8);assert.equal(chessChaosAction(row,{...admin,id:'outsider'},input,true,game).status,403);assert.equal(chessChaosAction(row,admin,input,false,game).status,409);assert.equal(chessChaosAction(row,admin,input,true,game).state.chaos.effect.scale,8);assert.equal(chessChaosAction(row,admin,{...input,scale:100},true,game).status,400);});
test('forced moves obey the same legal chess engine',()=>{const row=room();assert.equal(chessChaosAction(row,admin,{power:'force',move:{from:'e7',to:'e4'}},true,game).status,400);const result=chessChaosAction(row,admin,{power:'force',move:{from:'e7',to:'e5'}},true,game);assert.deepEqual(result.state.moves,['e4','e5']);assert.equal(result.state.turn,0);assert.equal(result.state.chaos.serial,1);});
