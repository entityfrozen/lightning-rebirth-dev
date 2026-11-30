import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=new URL('./node_modules/@useinterstellar/scramjet/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('package.json',root),'utf8'));
assert.equal(manifest.name,'@useinterstellar/scramjet');
assert.equal(manifest.version,'1.1.0-fixed');
const files=await readdir(root,{recursive:true});
const assets=files.filter(name=>/\.(js|wasm|mjs)$/.test(name)&&!name.startsWith('node_modules/'));
assert.ok(assets.length,'No JavaScript or WASM runtime assets found');
for(const name of assets.filter(name=>name.endsWith('.wasm'))){
 const bytes=await readFile(new URL(name,root));
 assert.deepEqual(bytes.subarray(0,8),Buffer.from([0,97,115,109,1,0,0,0]));
}
console.log(JSON.stringify({version:manifest.version,license:manifest.license??null,exports:manifest.exports??null,assets},null,2));
