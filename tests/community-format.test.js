import test from 'node:test';
import assert from 'node:assert/strict';
import {groupMessage,localDay} from '../public/community-format.js';
test('community groups only consecutive messages from the same member within five minutes',()=>{
 const first={userId:'a',role:'user',createdAt:'2026-11-30T12:00:00Z'};
 assert.equal(groupMessage(first,{...first,createdAt:'2026-11-30T12:04:00Z'}),true);
 assert.equal(groupMessage(first,{...first,createdAt:'2026-11-30T12:06:00Z'}),false);
 assert.equal(groupMessage(first,{...first,userId:'b'}),false);
 assert.equal(groupMessage(first,{...first,role:'moderator'}),false);
 assert.equal(groupMessage(null,first),false);
 assert.equal(groupMessage(first,{...first,createdAt:'bad'}),false);
 assert.equal(localDay('bad'),'');
});
