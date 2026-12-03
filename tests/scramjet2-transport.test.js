import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Scramjet 2.1 loads transport default exports rather than UMD globals',()=>{
 const shell=readFileSync(new URL('../public/browser-v2/index.html',import.meta.url),'utf8');
 const runtime=readFileSync(new URL('../public/browser-v2/runtime.js',import.meta.url),'utf8');
 const assembly=readFileSync(new URL('../scripts/assemble-browser.js',import.meta.url),'utf8');
 for(const name of ['epoxy','libcurl']){
  assert.ok(runtime.includes("import('/assets/scramjet2/"+name+"-client.mjs')"));
  assert.ok(assembly.includes("'"+name+"-client.mjs'"));
  assert.ok(!shell.includes(name+'-client.js'));
 }
 assert.match(runtime,/default:Client/);
 assert.match(runtime,/await getTransport\(transportName\)/);
 assert.doesNotMatch(runtime,/globalThis\.(EpoxyTransport|LibcurlTransport)/);
});
