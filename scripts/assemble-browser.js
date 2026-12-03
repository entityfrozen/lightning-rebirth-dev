import {awaitLibcurlWasm} from './libcurl-wasm.js';
import {createHash} from 'node:crypto';
import {useLocalSuffixList} from './scramjet-psl.js';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {cpSync,existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
const root=resolve('browser-runtime');
execFileSync('npm',['install','--prefix',root,'--ignore-scripts','--no-audit','--no-fund','--no-package-lock'],{stdio:'inherit'});
const require=createRequire(join(root,'package.json'));
const {baremuxPath}=require('@mercuryworkshop/bare-mux/node');
const {libcurlPath}=require('@mercuryworkshop/libcurl-transport');
const {epoxyPath}=require('@mercuryworkshop/epoxy-transport');
const {uvPath}=require('@titaniumnetwork-dev/ultraviolet');
const {scramjetPath}=require('@useinterstellar/scramjet/path');
const patch=resolve('third-party/interstellar/bare-mux.patch');
const patchRoot=resolve(baremuxPath,'..');
try {execFileSync('git',['apply','--check',patch],{cwd:patchRoot,stdio:'pipe'});execFileSync('git',['apply',patch],{cwd:patchRoot,stdio:'inherit'});} catch {
  execFileSync('git',['apply','--reverse','--check',patch],{cwd:patchRoot,stdio:'inherit'});
}
function copy(src,dst,names){
 mkdirSync(dst,{recursive:true});
 for(const name of names||readdirSync(src).filter(n=>/\.(?:m?js|wasm|json|txt)$/i.test(n))) {
  if(!existsSync(join(src,name)))throw Error('Missing browser runtime '+name);
  cpSync(join(src,name),join(dst,name),{recursive:true});
 }
}
copy(baremuxPath,'public/baremux',['index.mjs','worker.js']);
copy(libcurlPath,'public/libcurl');
copy(epoxyPath,'public/epoxy');
const curlBundle='public/libcurl/index.mjs';
writeFileSync(curlBundle,awaitLibcurlWasm(readFileSync(curlBundle,'utf8')));
copy(uvPath,'public/assets/ultraviolet',['uv.bundle.js','uv.client.js','uv.handler.js','uv.sw.js']);
copy(scramjetPath,'public/assets/scramjet',['scramjet.all.js','scramjet.sync.js','scramjet.wasm.wasm']);
const psl=readFileSync('third-party/publicsuffix/public_suffix_list.dat');
const pslHash=createHash('sha1').update('blob '+psl.length+'\0').update(psl).digest('hex');
if(pslHash!=='ecb2acd787af0bccae978457bae6819c2c275380')throw Error('Public suffix list integrity check failed');
cpSync('third-party/publicsuffix/public_suffix_list.dat','public/assets/scramjet/public_suffix_list.dat');
cpSync('third-party/publicsuffix/LICENSE','public/assets/scramjet/PSL-LICENSE.txt');
const bundle='public/assets/scramjet/scramjet.all.js';
writeFileSync(bundle,useLocalSuffixList(readFileSync(bundle,'utf8')));
console.log('Browser runtime assembled from pinned Interstellar dependencies, including the verified local public suffix list.');

// Keep the v2 packages separate from the existing 1.x runtime.
const {scramjetPath:scramjetV2Path}=require('@mercuryworkshop/scramjet/path');
const {controllerPath}=require('@mercuryworkshop/scramjet-controller/path');
const vendor='public/assets/scramjet2';
copy(scramjetV2Path,vendor,['scramjet.js','scramjet.wasm']);
copy(controllerPath,vendor,['controller.api.js','controller.sw.js','controller.inject.js']);
// Use the transports' official ESM entry points, as in the v2.1.0 demo.
cpSync(join(dirname(require.resolve('libcurl-transport-v2')),'index.mjs'),join(vendor,'libcurl-client.mjs'));
cpSync(join(dirname(require.resolve('epoxy-transport-v3')),'index.mjs'),join(vendor,'epoxy-client.mjs'));
copy(dirname(require.resolve('@mercuryworkshop/scramjet-utils')),vendor,['scramjet-utils.js']);
for(const file of ['scramjet.js','controller.api.js','controller.sw.js','controller.inject.js','scramjet-utils.js','libcurl-client.mjs','epoxy-client.mjs'])execFileSync(process.execPath,['--check',join(vendor,file)],{stdio:'inherit'});
console.log('Scramjet 2.1.0 official runtime assembled.');
