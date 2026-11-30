import {awaitLibcurlWasm} from './libcurl-wasm.js';
import {createHash} from 'node:crypto';
import {useLocalSuffixList} from './scramjet-psl.js';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {cpSync,existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
const root=resolve('browser-runtime');
execFileSync('npm',['install','--prefix',root,'--ignore-scripts','--no-audit','--no-fund','--no-package-lock'],{stdio:'inherit'});
const require=createRequire(join(root,'package.json'));
const {baremuxPath}=require('@mercuryworkshop/bare-mux/node');
const {libcurlPath}=require('@mercuryworkshop/libcurl-transport');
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
