import {execFileSync} from 'node:child_process';
import {cpSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {APP_ORIGIN} from '../public/browser-policy.js';

execFileSync(process.execPath,['scripts/assemble-browser.js'],{stdio:'inherit'});
const out='netlify-public';
rmSync(out,{recursive:true,force:true});
mkdirSync(out,{recursive:true});

// Publish the isolated browser only. Never copy the Chroma app or account data.
for(const path of ['browser-policy.js','browser-runtime','browser-v2','baremux','libcurl','epoxy','assets/scramjet','assets/scramjet2','assets/ultraviolet']){
 const dest=join(out,path);
 mkdirSync(dirname(dest),{recursive:true});
 cpSync(join('public',path),dest,{recursive:true});
}
const csp="default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self' wss:; frame-src 'self'; worker-src 'self' blob:; img-src 'self' data:; frame-ancestors "+APP_ORIGIN+"; base-uri 'none'; form-action 'none'";
writeFileSync(join(out,'_headers'),[
 '/*',
 '  X-Content-Type-Options: nosniff',
 '  Referrer-Policy: no-referrer',
 '  X-Robots-Tag: noindex, nofollow',
 '  Cache-Control: no-store',
 '  Content-Security-Policy: '+csp,
 '/browser-runtime/sw.js',
 '  Service-Worker-Allowed: /uv/',
 ''
].join('\n'));
console.log('Isolated Netlify browser assets assembled.');
