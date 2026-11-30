import test from 'node:test';
import assert from 'node:assert/strict';
import {mentionedUsers} from '../cloudflare/social.js';
test('mentions normalize, deduplicate and reject partial usernames',()=>{
 assert.deepEqual(mentionedUsers('Hi @Alice, @ALICE and @Bob_1; email@other.com @ab @abcdefghijklmnopqrstu'),['alice','bob_1']);
 assert.equal(mentionedUsers(Array.from({length:15},(_,i)=>'@user'+i).join(' ')).length,10);
});
