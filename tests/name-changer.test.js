import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTabTitle,normalizeTabIcon,faviconDomain,TAB_PRESETS,applyTabAppearance,BLANK_TAB_TITLE} from '../public/tab-appearance.js';
import {normalizeAccountPreferences} from '../public/account-state.js';
import {lookupFavicon,faviconRoute} from '../cloudflare/favicon.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
test('tab appearance is bounded and account preferences reject unsafe images',()=>{
 assert.equal(normalizeTabTitle('  My workspace  '),'My workspace');
 assert.equal(normalizeTabTitle(''),'Chroma');assert.equal(normalizeTabTitle(' '),' ');assert.equal(normalizeAccountPreferences({tabTitle:' '}).tabTitle,' ');assert.equal(normalizeTabTitle('a'.repeat(100)).length,80);
 assert.equal(normalizeTabIcon(png),png);assert.equal(normalizeTabIcon('https://example.com/icon.svg'),'');
 assert.equal(normalizeAccountPreferences({tabTitle:'Workspace',tabIcon:png}).tabIcon,png);
 assert.equal(normalizeAccountPreferences({tabIcon:'data:image/svg+xml,<svg/>'}).tabIcon,'');
 assert.equal(faviconDomain('https://www.wikipedia.org/wiki/Test?private=1'),'www.wikipedia.org');
 for(const invalid of ['localhost','127.0.0.1','https://user:pass@site.com','http://example.com:1234','file:///tmp/test','a.internal','hello world'])assert.equal(faviconDomain(invalid),null);
});
test('favicon lookup uses only fixed HTTPS service and known redirect host',async()=>{
 const bytes=Buffer.from(png.split(',')[1],'base64'),calls=[];
 const found=await lookupFavicon('https://example.com/private?secret=yes',async (url,options)=>{calls.push(url);assert.equal(options.redirect,'manual');return calls.length===1?new Response(null,{status:301,headers:{location:'https://t1.gstatic.com/faviconV2?x=1'}}):new Response(bytes,{headers:{'content-type':'image/png'}});});
 assert.equal(found.icon,png);assert.equal(found.domain,'example.com');assert.equal(new URL(calls[0]).searchParams.get('domain'),'example.com');assert.equal(calls[0].includes('secret'),false);
 let count=0;await assert.rejects(lookupFavicon('example.com',async()=>{count++;return new Response(null,{status:302,headers:{location:'https://untrusted.example.org/foo'}});}),/No usable/);assert.equal(count,1);
 await assert.rejects(lookupFavicon('example.com',async()=>new Response('<svg/>',{headers:{'content-type':'image/svg+xml'}})),/No usable/);
});
test('favicon finder requires authenticated same-origin POST',async()=>{
 const url=new URL('https://chroma.test/api/account/favicon'),args={fail:(status,error)=>Response.json({error},{status})};
 assert.equal((await faviconRoute(new Request(url),{},url,null,args)).status,401);
 assert.equal((await faviconRoute(new Request(url),{},url,{id:'a'},args)).status,405);
 assert.equal((await faviconRoute(new Request(url,{method:'POST',headers:{origin:'https://other.test'}}),{},url,{id:'a'},args)).status,403);
});

test('local preset paths are allowlisted and title/icon changes apply synchronously',()=>{
 const preset=TAB_PRESETS.find(x=>x.title==='GitHub');assert.ok(preset);
 assert.equal(normalizeTabIcon(preset.icon),preset.icon);
 assert.equal(normalizeTabIcon('/assets/tab-presets/unknown.svg'),'');
 assert.equal(normalizeTabIcon('/api/privacy/personal/image/012345678901234567890123'),'');
 assert.equal(normalizeAccountPreferences({tabTitle:preset.title,tabIcon:preset.icon}).tabIcon,preset.icon);
 const attrs={href:'/assets/chroma-tab.svg'},link={getAttribute:k=>attrs[k],setAttribute:(k,v)=>{attrs[k]=v;}},doc={title:'Chroma',getElementById:()=>link};
 applyTabAppearance({tabTitle:preset.title,tabIcon:preset.icon},doc);assert.equal(doc.title,preset.title);assert.equal(attrs.href,preset.icon);assert.equal(link.type,'image/svg+xml');
 applyTabAppearance({tabTitle:'Custom',tabIcon:png},doc);assert.equal(doc.title,'Custom');assert.equal(attrs.href,png);assert.equal(link.type,'image/png');
 applyTabAppearance({tabTitle:' ',tabIcon:png},doc);assert.equal(doc.title,'\u3164');assert.equal(BLANK_TAB_TITLE,'ㅤ');
});

import {browseIcons,iconLibraryRoute} from '../cloudflare/icon-library.js';
test('Iconify picker browses safe icon IDs and returns image-only previews',async()=>{
 const urls=[];const result=await browseIcons({query:'github',category:'brands',offset:0},async url=>{
  urls.push(new URL(url));if(url.includes('/search?'))return Response.json({icons:['simple-icons:github','bad/../:x','simple-icons:bad']});
  return new Response(url.includes('/bad.svg')?'<svg><script>alert(1)</script></svg>':'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1 1h20v20H1Z"/></svg>');
 });
 assert.equal(result.icons.length,1);assert.equal(result.icons[0].id,'simple-icons:github');assert.ok(result.icons[0].preview.startsWith('data:image/svg+xml;base64,'));
 assert.equal(urls.every(u=>u.origin==='https://api.iconify.design'),true);
 assert.equal(urls[0].searchParams.get('prefix'),'simple-icons');
 const browse=await browseIcons({query:'',category:'brands',offset:0},async url=>url.includes('/collection?')?Response.json({uncategorized:['github','google']}):new Response('<svg xmlns="http://www.w3.org/2000/svg"/>'));
 assert.equal(browse.icons.length,2);
 const url=new URL('https://chroma.test/api/account/icon-library'),args={fail:(status,error)=>Response.json({error},{status})};
 assert.equal((await iconLibraryRoute(new Request(url),{},url,null,args)).status,401);
 assert.equal((await iconLibraryRoute(new Request(url,{method:'POST',headers:{origin:'https://other.test'}}),{},url,{id:'a'},args)).status,403);
});

import {openEmbeddedTab} from '../public/embedded-tab.js';
test('embedded tab opens only the Chroma origin and handles blocked popups',()=>{
 assert.throws(()=>openEmbeddedTab({open:()=>null}),/blocked/);
 const node=()=>({style:{},children:[],append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}});
 const doc={head:node(),body:node(),documentElement:node(),createElement:node},tab={document:doc,opener:{},close(){}};
 const opened=openEmbeddedTab({open:(url,target)=>{assert.equal(url,'about:blank');assert.equal(target,'_blank');return tab;}});
 assert.equal(opened,tab);assert.equal(tab.opener,null);assert.equal(doc.title,'Chroma');assert.equal(doc.body.children[0].src,'https://chroma-staging.perissological.workers.dev/');assert.equal(doc.body.children[0].title,'Chroma');
});
