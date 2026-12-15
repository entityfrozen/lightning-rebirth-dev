import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeWorkspace} from '../public/account-state.js';
test('Cloaker appears directly before Inbox and survives workspace sync',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/data-scene="cloaker"[\s\S]*?<\/button><button aria-label="Inbox"/);
 const workspace=normalizeWorkspace({tabs:[{id:'cloaker-tab',scene:'cloaker',label:'Cloaker'}],active:'cloaker-tab'});
 assert.equal(workspace.tabs.at(-1).scene,'cloaker');assert.equal(workspace.active,'cloaker-tab');
});
