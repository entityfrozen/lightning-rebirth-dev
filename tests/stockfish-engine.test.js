import test from 'node:test';
import assert from 'node:assert/strict';
import {chessBots,classifyMove,parseEngineInfo,uciMove} from '../public/stockfish-engine.js';
test('bot roster',()=>assert.deepEqual(chessBots.map(b=>[b.name,b.elo]),[['Jordan',1],['Raheem',150],['Micheal',300],['Amare',25000],['Stockfish',1500]]));
test('ratings classify centipawn loss',()=>{assert.equal(classifyMove(0,true).name,'Best');assert.equal(classifyMove(10).name,'Excellent');assert.equal(classifyMove(30).name,'Good');assert.equal(classifyMove(80).name,'Inaccuracy');assert.equal(classifyMove(150).name,'Mistake');assert.equal(classifyMove(300).name,'Blunder');});
test('engine scores preserve mover perspective and ignore bounds',()=>{assert.equal(parseEngineInfo('info depth 8 multipv 2 score cp -35 nodes 100 pv e2e4').score,-35);assert.equal(parseEngineInfo('info depth 8 score cp 34 lowerbound pv e2e4'),null);assert.ok(parseEngineInfo('info depth 8 score mate -2 pv e2e4').score< -90000);assert.equal(uciMove({from:'e7',to:'e8',promotion:'n'}),'e7e8n');});
