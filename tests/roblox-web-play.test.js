import test from 'node:test';
import assert from 'node:assert/strict';
import {experienceUrl,isOfficialRobloxLaunch,isRobloxPreview,normalizeRobloxLibrary,webPlayCapabilities,ROBLOX_HOME,ROBLOX_DISCOVER} from '../public/roblox.js';
test('public experience IDs and URLs normalize to official HTTPS game pages',()=>{
 assert.equal(experienceUrl('12345'),'https://www.roblox.com/games/12345');
 assert.equal(experienceUrl('https://roblox.com/games/12345/Game-Name'),'https://www.roblox.com/games/12345');
 assert.equal(isOfficialRobloxLaunch(ROBLOX_HOME),true);
 assert.equal(isOfficialRobloxLaunch(ROBLOX_DISCOVER),true);
});
test('launcher rejects spoofed hosts, credentials, non-HTTPS and private session parameters',()=>{
 for(const url of ['https://roblox.com.evil.com/games/123','https://roblox.com@evil.com/games/123','https://a:b@www.roblox.com/games/123','http://www.roblox.com/games/123','https://www.roblox.com:8443/games/123','https://www.roblox.com/games/123?privateServerLinkCode=secret','https://www.roblox.com/games/123#session','javascript:alert(1)','https://www.roblox.com/login','0','-1']){
  assert.equal(experienceUrl(url),null);assert.equal(isOfficialRobloxLaunch(url),false);
 }
});
test('local library deduplicates and bounds only public game URLs',()=>{
 const result=normalizeRobloxLibrary({favorites:['42','https://roblox.com/games/42/Test','https://example.com/'],recent:Array.from({length:30},(_,i)=>String(i+1))});
 assert.deepEqual(result.favorites,['https://www.roblox.com/games/42']);assert.equal(result.recent.length,24);
});
test('diagnostics distinguish local GPU API presence from an available adapter',async()=>{
 const checks=Object.fromEntries(await webPlayCapabilities({WebAssembly:{instantiate(){},promising(){},Suspending(){}},navigator:{gpu:{requestAdapter:async()=>null}},Worker:function(){},document:{documentElement:{requestPointerLock(){}}}}));
 assert.equal(checks.WebAssembly,'Available');assert.equal(checks['WebGPU (informational)'],'No adapter found');assert.equal(checks['Promise integration (JSPI)'],'Available');
});

test('preview links are public and canonical',()=>{assert.equal(isRobloxPreview(ROBLOX_HOME),true);assert.equal(isRobloxPreview(ROBLOX_DISCOVER),true);assert.equal(isRobloxPreview('https://www.roblox.com/games/42'),true);assert.equal(isRobloxPreview('https://www.roblox.com/games/42/Game-Name'),true);assert.equal(isRobloxPreview('42'),false);assert.equal(isRobloxPreview('https://www.roblox.com/charts'),true);assert.equal(isRobloxPreview('https://www.roblox.com/login'),false);assert.equal(isRobloxPreview('https://www.roblox.com/games/42?ticket=secret'),false);});
