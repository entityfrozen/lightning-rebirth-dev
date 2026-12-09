import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {skipBotTurn,rewindBotTurn,weakestLegalMove} from '../public/chess-sandbox.js';
test('skip returns control to white and preserves history',()=>{const game=new Chess();game.move('e4');assert.equal(skipBotTurn(game),true);assert.equal(game.turn(),'w');assert.equal(game.history().length,2);game.move('d4');assert.equal(game.turn(),'b');assert.equal(rewindBotTurn(game),true);assert.equal(game.turn(),'w');});
test('checked bot cannot skip',()=>{const game=new Chess('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1');assert.equal(game.isCheck(),true);assert.equal(skipBotTurn(game),false);assert.equal(game.turn(),'b');});
test('weak bot chooses a legal move without mutating board',()=>{const game=new Chess();game.move('e4');const before=game.fen(),m=weakestLegalMove(game);assert.ok(m);assert.equal(game.fen(),before);assert.doesNotThrow(()=>game.move(m));});
