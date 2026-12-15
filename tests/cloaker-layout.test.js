import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Cloaker has a dedicated workspace with live preview, icon methods and both preset libraries',()=>{
 const settings=readFileSync(new URL('../public/settings.js',import.meta.url),'utf8');
 const editor=readFileSync(new URL('../public/name-changer.js',import.meta.url),'utf8');
 assert.match(settings,/if\(cloaker\)\{\s*const page=el\('section',null,'cloaker-page'\)/);
 for(const text of ['Live preview','Blank title','Search icons','Website URL','Upload PNG','My presets','Shared presets','Publish preset','Reset to Chroma'])assert.ok(editor.includes(text),text);
 assert.match(editor,/if\(admin\)\{shared\.classList/);
});
