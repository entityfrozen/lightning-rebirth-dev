import test from 'node:test';
import assert from 'node:assert/strict';
import {popupAddress,opensNewTab} from '../public/browser-policy.js';
const base='https://example.com/dir/page';
const origin='https://12345678-chroma-staging.perissological.workers.dev';
const decode=value=>value===origin+'/uv/encoded'?'https://example.org/path':null;
test('popup destinations preserve relative URLs and decode engine URLs',()=>{
 assert.equal(popupAddress('../next',base), 'https://example.com/next');
 assert.equal(popupAddress(origin+'/uv/encoded',base,decode,origin),'https://example.org/path');
 assert.equal(popupAddress('/uv/encoded',base,decode,origin),'https://example.org/path');
});
test('popup destinations reject private, privileged and unsafe URLs',()=>{
 for(const url of ['','about:blank','javascript:alert(1)','data:text/html,x','http://127.0.0.1/','https://foo.local/',origin+'/admin','https://user:password@example.com','https://example.com:444/'])assert.equal(popupAddress(url,base,decode,origin),null,url);
});
test('only new-window targets and modified clicks open new tabs',()=>{
 assert.equal(opensNewTab('_blank'),true);
 assert.equal(opensNewTab('named'),true);
 assert.equal(opensNewTab('_self'),false);
 assert.equal(opensNewTab('_top'),false);
 assert.equal(opensNewTab('',{button:1}),true);
 assert.equal(opensNewTab('',{ctrlKey:true}),true);
 assert.equal(opensNewTab('',{button:0}),false);
});
