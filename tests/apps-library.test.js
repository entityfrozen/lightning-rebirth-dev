import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Apps library contains the supported top-level game hubs including Roblox',()=>{
 const source=readFileSync(new URL('../public/apps.js',import.meta.url),'utf8');
 const catalog=JSON.parse(source.match(/const games=(.*);/)[1]);
 assert.deepEqual(catalog.map(game=>game[0]),['roblox','chess','2048','connect4','stack','mines','blockfall']);
 assert.doesNotMatch(source,/typerush|drawguess|battleship|reversi/i);
});

test('Blockfall is displayed as Tetris',()=>{
 const source=readFileSync(new URL('../public/apps.js',import.meta.url),'utf8');
 const catalog=JSON.parse(source.match(/const games=(.*);/)[1]);
 assert.equal(catalog.find(game=>game[0]==='blockfall')[1],'Tetris');
});

test('Quad Chess stays accessible inside Chess and room invites',()=>{const source=readFileSync(new URL('../public/apps.js',import.meta.url),'utf8');assert.match(source,/launch\('quad','Quad Chess'/);});
