import test from 'node:test';
import assert from 'node:assert/strict';
import {profilePresentation} from '../public/profile-ui.js';
test('profile presentation respects private profiles and validates visual values',()=>{
 assert.deepEqual(profilePresentation({username:'member',profile:null,online:true}),{name:'member',visible:false,accent:'#8298e8',banner:'night',bio:'',online:false});
 assert.equal(profilePresentation({username:'member',profile:{accent:'url(x)',banner:'external',bio:'Hi'}}).accent,'#8298e8');
 assert.equal(profilePresentation({username:'member',profile:{accent:'#123abc',banner:'aurora',bio:'Hi'},online:true}).online,true);
});
