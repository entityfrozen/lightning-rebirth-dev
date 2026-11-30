import test from 'node:test';
import assert from 'node:assert/strict';
import {mentionedUsers} from '../cloudflare/social.js';
import {chooseBrowserEngine} from '../public/browser.js';
import {APP_ORIGIN} from '../public/browser-policy.js';
test('Scramjet is the default on enabled search pages',()=>{
 assert.equal(chooseBrowserEngine('https://www.google.com/search?q=chroma',APP_ORIGIN),'scramjet');
 assert.equal(chooseBrowserEngine('https://example.com/',APP_ORIGIN),'scramjet');
 assert.equal(chooseBrowserEngine('https://127.0.0.1/',APP_ORIGIN),'external');
});
test('mentions normalize, deduplicate and reject partial usernames',()=>{
 assert.deepEqual(mentionedUsers('Hi @Alice, @ALICE and @Bob_1; email@other.com @ab @abcdefghijklmnopqrstu'),['alice','bob_1']);
 assert.equal(mentionedUsers(Array.from({length:15},(_,i)=>'@user'+i).join(' ')).length,10);
});
