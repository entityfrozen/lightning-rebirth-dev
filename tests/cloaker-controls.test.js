import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Cloaker offers manual title and favicon controls without preset websites',()=>{
 const source=readFileSync(new URL('../public/name-changer.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/TAB_PRESETS|Website presets|drawPresets/);
 for(const label of ['Tab title','Favicon picker','Favicon finder','Upload PNG','Reset to Chroma'])assert.ok(source.includes(label));
 assert.doesNotMatch(source,/if\(parent\.isConnected\)loadLibrary\(true\)/);
});
