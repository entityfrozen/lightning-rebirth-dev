import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeArcadeState,arcadeSelection} from '../public/arcade-library.js';
const sample=[['roblox','Roblox','Online'],['chess','Chess','Bots'],['mines','Minesweeper','Puzzle']];
test('arcade library normalizes bounded local preferences and removes unknown games',()=>{assert.deepEqual(normalizeArcadeState({favorites:['roblox','roblox','invalid'],recent:['chess'],theme:'invalid',view:'list',scanlines:true},sample.map(g=>g[0])),{favorites:['roblox'],recent:['chess'],theme:'graphite',view:'list',sort:'library',scanlines:true});});
test('library filters and recent sort preserve the game catalog',()=>{const state=normalizeArcadeState({favorites:['mines'],recent:['mines','roblox'],sort:'recent'},sample.map(g=>g[0]));assert.deepEqual(arcadeSelection(sample,state,'all').map(g=>g[0]),['mines','roblox','chess']);assert.deepEqual(arcadeSelection(sample,state,'multi','chess').map(g=>g[0]),['chess']);assert.deepEqual(arcadeSelection(sample,state,'favorites').map(g=>g[0]),['mines']);assert.deepEqual(sample.map(g=>g[0]),['roblox','chess','mines']);});
