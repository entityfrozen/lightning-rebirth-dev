import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,normalizePreferences,readPreferences,savePreferences,applyPreferences} from '../public/preferences.js';
import {parseAddress} from '../public/browser-policy.js';
function store(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
test('settings migrate old preferences and isolate accounts',()=>{
 const storage=store();storage.setItem('chroma.theme.a','glassmorphic');storage.setItem('chroma.motion','off');
 assert.equal(Object.hasOwn(readPreferences(storage,'a'),'theme'),false);assert.equal(readPreferences(storage,'a').motion,false);
 assert.equal(savePreferences(storage,'a',{...defaults,accent:'mint',search:'bing'}),true);
 assert.equal(readPreferences(storage,'a').accent,'mint');assert.equal(readPreferences(storage,'b').accent,'neutral');
});
test('invalid settings are sanitized and blocked storage is safe',()=>{
 assert.deepEqual(normalizePreferences({theme:'bad',motion:'false',extra:'bad'}),defaults);
 const bad={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
 assert.deepEqual(readPreferences(bad,'a'),defaults);assert.equal(savePreferences(bad,'a',defaults),false);
 const body={dataset:{theme:'glassmorphic'}};applyPreferences({...defaults,reducedMotion:true,chatDensity:'compact'},body);assert.equal(Object.hasOwn(body.dataset,'theme'),false);assert.equal(body.dataset.motion,'reduced');assert.equal(body.dataset.chatDensity,'compact');
});
test('search engine preference only affects search terms, not direct addresses',()=>{
 assert.equal(parseAddress('hello world','bing'),'https://www.bing.com/search?q=hello%20world');
 assert.equal(parseAddress('hello world','duckduckgo'),'https://duckduckgo.com/?q=hello%20world');
 assert.equal(parseAddress('hello world','invalid'),'https://www.google.com/search?q=hello%20world');
 assert.equal(parseAddress('youtube.com','bing'),'https://youtube.com/');
 assert.equal(parseAddress('javascript:alert(1)','bing'),null);
});

test('reasoning default is validated',()=>{assert.equal(normalizePreferences({aiMode:'ultra'}).aiMode,'ultra');assert.equal(normalizePreferences({aiMode:'invalid'}).aiMode,'instant');});

test('Prism web search is enabled by default and respects saved opt-outs',()=>{
 assert.equal(defaults.aiSearch,true);
 assert.equal(normalizePreferences({}).aiSearch,true);
 assert.equal(normalizePreferences({aiSearch:false}).aiSearch,false);
 const storage=store();assert.equal(readPreferences(storage,'a').aiSearch,true);
 savePreferences(storage,'a',{...defaults,aiSearch:false});assert.equal(readPreferences(storage,'a').aiSearch,false);
});
