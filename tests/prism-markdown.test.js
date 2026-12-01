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

test('Prism parses Markdown tables without trusting HTML',()=>{
 const blocks=parseBlocks('Compare:\n| Mode | Speed |\n| --- | :---: |\n| Instant | Fast |\n| Smart | <script> |');
 assert.deepEqual(blocks.map(x=>x.type),['paragraph','table']);
 assert.deepEqual(blocks[1].headers,['Mode','Speed']);
 assert.deepEqual(blocks[1].rows,[['Instant','Fast'],['Smart','<script>']]);
});

test('inline citations only link to matching safe sources, not code or invented IDs',()=>{
 const sources=[{url:'https://example.com/a',title:'A'},{url:'javascript:bad',title:'Bad'}];
 const tokens=inlineTokens('Claim [1] [2] [9] \x60[1]\x60',sources);
 assert.deepEqual(tokens.filter(x=>x.type==='citation'),[{type:'citation',text:'[1]',url:'https://example.com/a',title:'A'}]);
 assert.equal(tokens.at(-1).type,'code');
 assert.equal(inlineTokens('[1]')[0].type,'text');
});

test('hidden web citations preserve ordinary numbers, links and inline code',()=>{
 const tokens=inlineTokens('Claim [1] [9] \x60[1]\x60 [docs](https://example.com)',[{url:'https://example.com'}],{hideCitations:true});
 assert.equal(tokens.some(x=>x.type==='citation'),false);
 assert.equal(tokens.some(x=>x.type==='text'&&x.text==='[1]'),false);
 assert.equal(tokens.some(x=>x.type==='text'&&x.text==='[9]'),true);
 assert.equal(tokens.some(x=>x.type==='code'&&x.text==='[1]'),true);
 assert.equal(tokens.some(x=>x.type==='link'),true);
});
