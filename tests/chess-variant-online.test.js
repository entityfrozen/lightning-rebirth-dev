import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {fromChess,squareIndex,occupant} from '../public/armory-rules.js';
import {chessVariantAction} from '../cloudflare/rooms-v2.js';
const admin={id:'a',role:'admin'},member={id:'b',role:'user'};
const row=()=>({kind:'chess',seats:[{id:'a'},{id:'b'}],state:{moves:[],turn:0,result:0,winner:null}});
test('online editing requires a seated admin and restores the original game',()=>{
 const base=row();assert.equal(chessVariantAction(base,member,{action:'variant-owner',op:'open'},true).status,403);
 assert.equal(chessVariantAction(base,{...admin,id:'x'},{action:'variant-owner',op:'open'},true).status,403);
 const open=chessVariantAction(base,admin,{action:'variant-owner',op:'open'},true).state;
 assert.equal(open.variant.pieces.length,32);
 const modified={...base,state:open};
 const edit=chessVariantAction(modified,admin,{action:'variant-owner',op:'spawn',type:'giant',side:'w',at:0,replace:true},true).state;
 assert.equal(occupant(edit.variant,9).type,'giant');
 const restored=chessVariantAction({...base,state:edit},admin,{action:'variant-owner',op:'restore'},true).state;
 assert.equal(restored.variant,undefined);assert.deepEqual(restored.moves,[]);assert.equal(restored.turn,0);
});
test('ordinary players cannot edit, but can move their own pieces',()=>{
 const state=fromChess(new Chess());state.turn='b';
 const r={...row(),state:{...row().state,variant:state,turn:1}};
 assert.equal(chessVariantAction(r,member,{action:'variant-owner',op:'win'},true).status,403);
 const pawn=occupant(state,squareIndex('e7'));
 const next=chessVariantAction(r,member,{action:'variant-move',piece:pawn.id,to:squareIndex('e5')},true).state;
 assert.equal(next.turn,0);assert.equal(occupant(next.variant,squareIndex('e5')).id,pawn.id);
 assert.equal(chessVariantAction(r,admin,{action:'variant-move',piece:pawn.id,to:squareIndex('e5')},true).status,409);
});
