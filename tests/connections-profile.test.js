import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProfile} from '../cloudflare/connections.js';
const profile={bio:'  Hello  ',accent:'#123abc',banner:'aurora',visibility:'friends',dm_policy:'friends',presence:true};
test('profile values are bounded and normalized',()=>{assert.deepEqual(normalizeProfile(profile),{...profile,bio:'Hello',presence:1});for(const change of [{bio:'x'.repeat(241)},{accent:'url(x)'},{visibility:'everyone'},{banner:'https://example.com'},{dm_policy:'everyone'},{presence:'true'}])assert.equal(normalizeProfile({...profile,...change}),null);});
