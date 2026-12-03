import test from 'node:test';
import assert from 'node:assert/strict';
import {connectMove,connectWinner,slide2048} from '../public/game-rules.js';
import {initialGame,applyGameMove} from '../cloudflare/games.js';
test('Connect 4 gravity and win',()=>{let b=Array(42).fill(0);for(let c=0;c<4;c++)b=connectMove(b,c,1);assert.equal(b[35],1);assert.equal(connectWinner(b),1);assert.equal(connectMove(b,7,2),null);});
test('2048 merges once',()=>{const r=slide2048([2,2,2,2,...Array(12).fill(0)],'left');assert.deepEqual(r.board.slice(0,4),[4,4,0,0]);assert.equal(r.score,8);});
test('chess legal moves and turns',()=>{const start=initialGame('chess');assert.equal(applyGameMove('chess',start,{from:'e2',to:'e5'}),null);const next=applyGameMove('chess',start,{from:'e2',to:'e4'});assert.equal(next.turn,2);assert.deepEqual(next.moves,['e4']);assert.equal(applyGameMove('chess',next,{from:'d2',to:'d4'}),null);});
