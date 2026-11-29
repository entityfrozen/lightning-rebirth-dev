import {cp,mkdir,rm,writeFile} from 'node:fs/promises';
import './assemble-media.js';
const output=new URL('../pages-dist/',import.meta.url);
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
await cp(new URL('../public/',import.meta.url),output,{recursive:true});
await cp(new URL('../pages/worker.js',import.meta.url),new URL('_worker.js',output));
await writeFile(new URL('_routes.json',output),JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
await writeFile(new URL('_headers',output),`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-src 'self' about: https:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'
`);
console.log('Pages output ready in pages-dist');
