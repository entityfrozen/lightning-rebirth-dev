import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Chess 2.0 has all twelve shaded standard pieces and both wood textures',()=>{
 for(const name of [...['w','b'].flatMap(c=>['K','Q','R','B','N','P'].map(p=>c+p)),'maple','walnut']){
  const art=readFileSync(new URL('../public/assets/games/staunton/'+name+'.svg',import.meta.url),'utf8');
  assert.match(art,/<svg\b/);assert.match(art,/<linearGradient\b/);assert.doesNotMatch(art,/<script\b/i);
 }
});
test('Chess studio retains real bot, queue and private game entry points',()=>{
 const source=readFileSync(new URL('../public/apps.js',import.meta.url),'utf8');
 for(const key of ['queue-start','queue-poll','queue-cancel','Play Bots','Matchmaking','New Game','TBD','pointerDown','pointerUp'])assert.ok(source.includes(key),key);
});
