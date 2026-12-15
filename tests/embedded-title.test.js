import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmbeddedTab,syncEmbeddedTitle,syncEmbeddedAppearance} from '../public/embedded-tab.js';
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

test('the wrapper receives the selected favicon and live updates without touching other sites',()=>{
 const links=new Map(),doc={title:'',head:{append(node){links.set(node.id,node);}},documentElement:{style:{}},body:{style:{},replaceChildren(frame){this.frame=frame;}},createElement(){return {style:{},setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];}};},getElementById(id){return id==='chroma-embedded-app'?this.body.frame:links.get(id);}};
 const parent={origin:NEW_PAGES_APP_ORIGIN,location:{href:'about:blank'},document:doc,opener:{},close(){}};
 openEmbeddedTab({origin:NEW_PAGES_APP_ORIGIN,open:()=>parent},{tabTitle:'My tab',tabIcon:'/assets/tab-presets/github.svg'});
 const favicon=doc.getElementById('chroma-tab-icon');
 assert.equal(favicon.href,NEW_PAGES_APP_ORIGIN+'/assets/tab-presets/github.svg');
 const win={origin:parent.origin,parent,top:parent,frameElement:doc.body.frame};doc.body.frame.contentWindow=win;
 assert.equal(syncEmbeddedAppearance({tabTitle:'Updated',tabIcon:'/assets/tab-presets/wikipedia.svg'},win),true);
 assert.equal(favicon.href,NEW_PAGES_APP_ORIGIN+'/assets/tab-presets/wikipedia.svg');assert.equal(doc.title,'Updated');
 assert.equal(syncEmbeddedAppearance({tabTitle:'Chroma',tabIcon:''},win),true);
 assert.equal(favicon.href,NEW_PAGES_APP_ORIGIN+'/assets/chroma-tab.svg');
 parent.location.href=NEW_PAGES_APP_ORIGIN+'/';
 assert.equal(syncEmbeddedAppearance({tabTitle:'Do not change',tabIcon:'/assets/tab-presets/github.svg'},win),false);
 assert.equal(favicon.href,NEW_PAGES_APP_ORIGIN+'/assets/chroma-tab.svg');assert.equal(doc.title,'Chroma');
});
