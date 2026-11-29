import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {viewMarker} from '../public/boba/view-markers.js';

test('browser recovery controls remain with Celestial Originals',()=>{
 const browser=readFileSync(new URL('../src/Browser.jsx',import.meta.url),'utf8');
 for(const snippet of ['navigator.clipboard.writeText(visibleUrl)','onClick={reconnect}','onClick={closeOtherTabs}']){
  assert.ok(browser.includes(snippet),snippet);
 }
});

test('Chroma navigation separates Home, Browser and Chat',()=>{
 const native=readFileSync(new URL('../public/boba/native.js',import.meta.url),'utf8');
 const template=readFileSync(new URL('../public/boba/index.template.html',import.meta.url),'utf8');
 const shell=readFileSync(new URL('../public/boba/shell.js',import.meta.url),'utf8');
 const chroma=readFileSync(new URL('../public/boba/chroma-workspace.js',import.meta.url),'utf8');
 assert.ok(native.includes('mountChroma'));
 assert.match(chroma,/sidebar-tabs/);
 assert.match(chroma,/data-form="url"/);
 assert.match(chroma,/data-browser-tab/);
 assert.match(chroma,/data-close-tab/);
 assert.match(chroma,/browser\.navigate\(/);
 assert.match(native,/chroma\?\.sync\(id\)/);
 assert.ok(!native.includes('mountArcade'), 'retired Library stays unmounted');
 assert.ok(native.includes("mountBrowser(view('browser'))"));
 assert.ok(template.includes('id="root"'), 'minimal HTML has the app root');
 for(const name of ['home','browser']){
  assert.ok(shell.includes('data-view=')&&shell.includes(viewMarker(name)),name+' view is mounted by the bundled shell');
 }
 assert.ok(!shell.includes('Brightpath Library'));
 assert.ok(!/data-view=.{0,4}apps/.test(shell));
 assert.ok(native.includes("mountChat(view('chat'),user)"));
});
