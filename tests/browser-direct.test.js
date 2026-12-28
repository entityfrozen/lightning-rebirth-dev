import test from 'node:test';
import assert from 'node:assert/strict';
import {browserLaunchMode,isDirectBrowserLink,terminalBrowserState} from '../public/browser.js';
test('Roblox hostnames use the official browser; other public websites retain embedding',()=>{
 for(const url of ['https://roblox.com/','https://www.roblox.com/games/42','https://play.roblox.com/'])assert.equal(browserLaunchMode(url),'direct');
 for(const url of ['https://www.youtube.com/','https://www.wikipedia.org/','https://roblox.com.other.org/'])assert.equal(browserLaunchMode(url),'embedded');
 for(const url of ['http://127.0.0.1/','https://localhost/','https://user@roblox.com/','javascript:alert(1)'])assert.equal(browserLaunchMode(url),'unsupported');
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
