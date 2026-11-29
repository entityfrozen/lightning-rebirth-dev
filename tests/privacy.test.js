import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldCover,readPrivacy,savePrivacy} from '../public/privacy.js';
test('privacy screen is opt-in and restores on focus',()=>{
 assert.equal(shouldCover({enabled:false,hidden:true,focused:false}),false);
 assert.equal(shouldCover({enabled:true,hidden:true,focused:false}),true);
 assert.equal(shouldCover({enabled:true,hidden:false,focused:false}),true);
 assert.equal(shouldCover({enabled:true,hidden:false,focused:true}),false);
 assert.equal(shouldCover({enabled:true,hidden:false,focused:false,frameFocused:true}),false);
 assert.equal(shouldCover({enabled:true,hidden:true,focused:false,frameFocused:true}),true);
});
test('privacy preferences are isolated per account',()=>{
 const map=new Map(),storage={getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};
 assert.equal(readPrivacy(storage,'a'),false);
 assert.equal(savePrivacy(storage,'a',true),true);
 assert.equal(readPrivacy(storage,'a'),true);
 assert.equal(readPrivacy(storage,'b'),false);
});
