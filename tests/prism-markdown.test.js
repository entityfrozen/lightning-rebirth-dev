import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBlocks,inlineTokens,safeLink} from '../public/prism-markdown.js';
test('Prism formats headings, lists, fenced code and unfinished fences',()=>{
 const fence='\x60\x60\x60';
 const blocks=parseBlocks('# Hello\n\n- one\n- two\n\n'+fence+'js\nconst x = 1;\n'+fence+'\n\n'+fence+'py\nprint(1)');
 assert.deepEqual(blocks.map(b=>b.type),['heading','list','code','code']);
 assert.deepEqual(blocks[1].items,['one','two']);assert.equal(blocks[2].language,'js');assert.equal(blocks[3].text,'print(1)');
});
test('Prism treats model HTML as text and disallows dangerous link schemes',()=>{
 assert.deepEqual(parseBlocks('<img src=x onerror=alert(1)>'),[{type:'paragraph',text:'<img src=x onerror=alert(1)>'}]);
 assert.equal(safeLink('javascript:alert(1)'),null);assert.equal(safeLink('data:text/html,x'),null);assert.equal(safeLink('https://user:pass@example.com'),null);
 assert.equal(inlineTokens('[link](https://example.com)')[0].type,'link');assert.equal(inlineTokens('[link](javascript:evil)')[0].type,'text');
 assert.equal(inlineTokens('**bold**')[0].type,'strong');
});
