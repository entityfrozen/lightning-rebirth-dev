import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {fromChess,ownerEdit,occupant,applyMove,squareIndex} from '../public/armory-rules.js';
test('admin placement can replace occupied squares and actual giant footprint',()=>{const s=fromChess(new Chess());const at=squareIndex('a8');assert.equal(ownerEdit(s,{op:'spawn',type:'giant',side:'w',at}),null);const n=ownerEdit(s,{op:'spawn',type:'giant',side:'w',at,replace:true}).state;assert.equal(occupant(n,at).type,'giant');assert.equal(occupant(n,at+9).type,'giant');assert.equal(s.pieces.length,32);});
test('freeze skips even an attacked king in variant play',()=>{const s=fromChess(new Chess());const n=ownerEdit(s,{op:'freeze'},'w').state;const p=occupant(n,squareIndex('e2'));const next=applyMove(n,p.id,squareIndex('e4')).state;assert.equal(next.turn,'w');assert.equal(next.frozen,'b');});
test('deleting king and purging army are real overrides',()=>{const s=fromChess(new Chess());const n=ownerEdit(s,{op:'purge'},'w').state;assert.equal(n.pieces.filter(p=>p.side==='b').length,1);const king=n.pieces.find(p=>p.side==='b');assert.equal(ownerEdit(n,{op:'delete',id:king.id},'w').state.winner,'w');});
