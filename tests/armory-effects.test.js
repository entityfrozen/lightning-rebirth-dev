import test from 'node:test';
import assert from 'node:assert/strict';
import {summon,applyMove,occupant,moveTargets,proxyFen} from '../public/armory-rules.js';
const empty=()=>({pieces:[],nextId:1,turn:'w',winner:null,log:[]});
const place=(s,type,side,at)=>summon(s,type,side,at).state;
test('Cirno automatically creates two shards after teleporting',()=>{
 let s=place(empty(),'cirno','w',40);s=place(s,'p','b',28);
 const out=applyMove(s,1,28).state;assert.equal(out.pieces.filter(p=>p.type==='shard').length,2);assert.equal(out.fx.kind,'ice');assert.equal(out.fx.to,28);assert.equal(out.turn,'b');assert.equal(s.pieces.length,2);
});
test('railgun captures along a bounded beam but stops at a friendly piece',()=>{
 let s=place(empty(),'railgun','w',40);s=place(s,'p','b',24);s=place(s,'n','b',16);s=place(s,'p','w',8);s=place(s,'n','b',0);
 const out=applyMove(s,1,32).state;assert.equal(occupant(out,24),null);assert.equal(occupant(out,16),null);assert.equal(occupant(out,8).side,'w');assert.equal(occupant(out,0).side,'b');assert.equal(out.fx.kind,'rail');assert.deepEqual(out.fx.targets,[24,16]);assert.equal(out.turn,'b');
});
test('thunder chains deterministically and does not attack friendly pieces',()=>{
 let s=place(empty(),'storm','w',40);s=place(s,'p','b',18);s=place(s,'n','b',3);s=place(s,'p','w',27);
 const out=applyMove(s,1,25).state;assert.equal(out.fx.kind,'lightning');assert.equal(out.fx.moves.length,2);assert.equal(out.pieces.length,2);assert.equal(occupant(out,27).side,'w');
 assert.deepEqual(applyMove(s,1,25).state,out);
});
test('gravity moves nearby enemies without overlapping or moving allies',()=>{
 let s=place(empty(),'singularity','w',45);s=place(s,'p','b',11);s=place(s,'n','b',19);s=place(s,'p','w',26);
 const out=applyMove(s,1,27).state;assert.equal(out.fx.kind,'gravity');assert.equal(out.fx.moves[0].type,'p');assert.equal(out.fx.actor.type,'singularity');assert.equal(occupant(out,19).type,'p');assert.equal(occupant(out,11),null);assert.equal(occupant(out,26).side,'w');assert.equal(new Set(out.pieces.map(p=>p.at)).size,out.pieces.length);
});
test('custom effects respect turn ownership, and remote state stays deterministic',()=>{
 const s=place(empty(),'railgun','b',40);assert.equal(applyMove(s,1,32),null);assert.ok(moveTargets(s,s.pieces[0]).includes(32));assert.match(proxyFen(s),/r/);
});
