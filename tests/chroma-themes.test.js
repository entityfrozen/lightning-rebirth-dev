import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromaThemes,resolveChromaTheme} from '../public/boba/chroma-themes.js';
test('Chroma exposes exactly three theme choices and migrates old palettes',()=>{
 assert.deepEqual(chromaThemes.map(([id])=>id),['dark','glassmorphic','frosted-glass']);
 for(const [id] of chromaThemes)assert.equal(resolveChromaTheme(id),id);
 for(const old of ['viper','boba','touhou',null,'invalid'])assert.equal(resolveChromaTheme(old),'glassmorphic');
});
test('Every Chroma theme has its own shared surface rules',()=>{
 const css=readFileSync(new URL('../public/boba/chroma-scenes.css',import.meta.url),'utf8');
 for(const [id] of chromaThemes)assert.ok(css.includes('[data-chroma-theme="'+id+'"]'));
 const settings=readFileSync(new URL('../public/boba/settings.js',import.meta.url),'utf8');
 assert.ok(settings.includes('chromaThemes.map'));
 assert.ok(settings.includes("localStorage.setItem('celestial.boba.theme'"));
});
