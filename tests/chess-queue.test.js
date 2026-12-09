import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../cloudflare/rooms-v2.js',import.meta.url),'utf8');
test('matchmaking uses an atomic conditional room insert and queue assignment',()=>{assert.match(source,/await db\.batch\(\[insert,assign\]\)/);assert.match(source,/q\.room_id IS NULL AND q\.seen>=\?/);assert.match(source,/NOT EXISTS\(SELECT 1 FROM c12_blocks WHERE owner IN/);});
test('queue supports separate two and four player modes',()=>{assert.match(source,/classic:\{kind:'chess',size:2/);assert.match(source,/quad:\{kind:'quad',size:4/);assert.match(source,/teams:\{kind:'quad',size:4/);});
