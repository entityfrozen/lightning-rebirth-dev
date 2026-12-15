import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmbeddedTab,syncEmbeddedTitle} from '../public/embedded-tab.js';
import {NEW_PAGES_APP_ORIGIN} from '../public/browser-policy.js';

test('the launcher applies the saved title to the blank document immediately',()=>{
 const doc={title:'',head:{append(){}},documentElement:{style:{}},body:{style:{},replaceChildren(frame){this.frame=frame;}},createElement(){return {style:{}};}};
 const tab={document:doc,opener:{},close(){}};
 const win={origin:NEW_PAGES_APP_ORIGIN,open:(url)=>{assert.equal(url,'about:blank');return tab;}};
 assert.equal(openEmbeddedTab(win,{tabTitle:'My workspace'}),tab);
 assert.equal(doc.title,'My workspace');assert.equal(doc.body.frame.src,NEW_PAGES_APP_ORIGIN+'/');assert.equal(tab.opener,null);
});
test('live title updates stay inside the matching same-origin blank wrapper',()=>{
 const doc={title:'Chroma'},parent={origin:NEW_PAGES_APP_ORIGIN,location:{href:'about:blank'},document:doc};
 const win={origin:parent.origin,parent,top:parent};
 const frame={contentWindow:win};win.frameElement=frame;
 doc.getElementById=id=>id==='chroma-embedded-app'?frame:null;
 assert.equal(syncEmbeddedTitle('New title',win),true);
 assert.equal(doc.title,'New title');
 assert.equal(syncEmbeddedTitle(' ',win),true);assert.equal(doc.title,'\u3164');
 parent.location.href=NEW_PAGES_APP_ORIGIN+'/';
 assert.equal(syncEmbeddedTitle('Do not change',win),false);
 parent.location.href='about:blank';parent.origin='https://example.com';
 assert.equal(syncEmbeddedTitle('Do not change',win),false);
 assert.equal(doc.title,'\u3164');
});
