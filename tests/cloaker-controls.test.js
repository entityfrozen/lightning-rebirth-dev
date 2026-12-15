import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Cloaker offers manual title and favicon controls without preset websites',()=>{
 const source=readFileSync(new URL('../public/name-changer.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/TAB_PRESETS|Website presets|drawPresets/);
 for(const label of ['Tab title','Favicon picker','Favicon finder','Upload PNG','Reset to Chroma'])assert.ok(source.includes(label));
 assert.doesNotMatch(source,/if\(parent\.isConnected\)loadLibrary\(true\)/);
});

import {normalizeCloakerPresets,normalizeAccountPreferences} from '../public/account-state.js';
test('personal presets preserve title and approved icons and reject invalid entries',()=>{
 const raw=[{id:'one',name:' My preset ',tabTitle:'Example',tabIcon:'/assets/tab-presets/github.svg'},{id:'two',name:'Blank',tabTitle:' ',tabIcon:'javascript:bad'},{id:'one',name:'Duplicate'},{id:'invalid!',name:'Invalid'}];
 const result=normalizeCloakerPresets(raw);
 assert.deepEqual(result,[{id:'one',name:'My preset',tabTitle:'Example',tabIcon:'/assets/tab-presets/github.svg'},{id:'two',name:'Blank',tabTitle:' ',tabIcon:''}]);
 assert.deepEqual(normalizeAccountPreferences({cloakerPresets:raw}).cloakerPresets,result);
 assert.deepEqual(normalizeAccountPreferences({}).cloakerPresets,[]);
 assert.equal(normalizeCloakerPresets(Array.from({length:20},(_,i)=>({id:'preset-'+i,name:'Preset '+i}))).length,12);
});
