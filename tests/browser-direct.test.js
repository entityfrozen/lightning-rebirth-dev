import test from 'node:test';
import assert from 'node:assert/strict';
import {browserLaunchMode,isDirectBrowserLink,terminalBrowserState,mountBrowser} from '../public/browser.js';
import {NEW_PAGES_APP_ORIGIN} from '../public/browser-policy.js';
test('Roblox hostnames use the official browser; other public websites retain embedding',()=>{
 for(const url of ['https://roblox.com/','https://www.roblox.com/games/42','https://play.roblox.com/'])assert.equal(browserLaunchMode(url),'direct');
 for(const url of ['https://www.youtube.com/','https://www.wikipedia.org/','https://roblox.com.other.org/'])assert.equal(browserLaunchMode(url),'embedded');
 for(const url of ['http://127.0.0.1/','https://localhost/','https://user@roblox.com/','javascript:alert(1)'])assert.equal(browserLaunchMode(url),'unsupported');
});
test('experimental entry is limited to explicitly chosen public Roblox pages',()=>{
 for(const url of ['https://www.roblox.com/','https://www.roblox.com/discover','https://www.roblox.com/games/42'])assert.equal(browserLaunchMode(url,true),'embedded');
 for(const url of ['https://www.roblox.com/login','https://auth.roblox.com/','https://www.roblox.com/games/42?privateServerLinkCode=secret','https://play.roblox.com/'])assert.equal(browserLaunchMode(url,true),'direct');
 assert.equal(browserLaunchMode('http://169.254.169.254/',true),'unsupported');
});
test('only explicitly marked public HTTP(S) direct links open outside Chroma',()=>{
 const link={target:'_blank',href:'https://www.wikipedia.org/',dataset:{browserDirect:'true'}};
 assert.equal(isDirectBrowserLink(link),true);
 assert.equal(isDirectBrowserLink({...link,dataset:{}}),false);
 assert.equal(isDirectBrowserLink({...link,target:'_self'}),false);
 assert.equal(isDirectBrowserLink({...link,href:'http://169.254.169.254/'}),false);
});
test('opening and retry progress cannot clear the page loading deadline',()=>{
 assert.equal(terminalBrowserState({message:'Opening example.org…',error:false}),false);
 assert.equal(terminalBrowserState({message:'Retrying with Libcurl…',error:false}),false);
 assert.equal(terminalBrowserState({message:'Loaded · Scramjet 2.1',error:false}),true);
 assert.equal(terminalBrowserState({message:'DNS failed',error:true}),true);
});

test('public Roblox preview uses the isolated engine and does not save a session redirect',async()=>{
 const listeners=new Map(),nav=[],timers=new Set();
 class Node {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.contentWindow={postMessage:(data,origin)=>this.sent={data,origin}};}
  append(...nodes){this.children.push(...nodes);for(const node of nodes)node.parent=this;}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(){}
  replaceWith(node){const i=this.parent.children.indexOf(this);this.parent.children[i]=node;node.parent=this.parent;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
 }
 const origin='https://chroma-backend.perissological.workers.dev',tab={url:'https://www.roblox.com/games/42',robloxExperiment:true},stage=new Node('main');
 const runtime={
  document:{createElement:tag=>new Node(tag)},
  window:{addEventListener:(type,fn)=>listeners.set(type,fn),removeEventListener:type=>listeners.delete(type)},
  location:{origin:NEW_PAGES_APP_ORIGIN},
  loadSession:async()=>({origin,ticket:'test-ticket'}),
  setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn)
 };
 const dispose=mountBrowser(stage,tab,{api:()=>{},account:'test',engine:'ultraviolet',onNavigate:url=>nav.push(url),runtime});
 await Promise.resolve();
 const shell=stage.children[0],frame=shell.children.find(n=>n.tagName==='iframe');
 assert.equal(frame.src,origin+'/browser-v2/?parent=new-pages');
 const send=data=>listeners.get('message')({source:frame.contentWindow,origin,data});
 send({type:'chroma-browser-ready'});assert.equal(frame.sent.data.engine,'scramjet2');assert.equal(frame.sent.data.url,tab.url);
 send({type:'chroma-browser-url',url:'https://www.roblox.com/games/42/Game-Name'});assert.deepEqual(nav,['https://www.roblox.com/games/42/Game-Name']);
 send({type:'chroma-browser-url',url:'https://www.roblox.com/login?ticket=secret'});assert.equal(frame.src,'about:blank');assert.equal(nav.length,1);
 dispose();assert.equal(listeners.has('message'),false);
});
