import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Apps library contains only the seven supported games',()=>{
 const source=readFileSync(new URL('../public/apps.js',import.meta.url),'utf8');
 const catalog=JSON.parse(source.match(/const games=(.*);/)[1]);
 assert.deepEqual(catalog.map(game=>game[0]),['chess','2048','connect4','stack','quad','mines','blockfall']);
 assert.doesNotMatch(source,/typerush|drawguess|battleship|reversi/i);
});

test('Blockfall is displayed as Tetris',()=>{
 const source=readFileSync(new URL('../public/apps.js',import.meta.url),'utf8');
 const catalog=JSON.parse(source.match(/const games=(.*);/)[1]);
 assert.equal(catalog.find(game=>game[0]==='blockfall')[1],'Tetris');
});
