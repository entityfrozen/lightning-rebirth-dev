import {mkdir,copyFile,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';

const require=createRequire(import.meta.url);
const {scramjetPath}=require('@mercuryworkshop/scramjet/path');
const {controllerPath}=require('@mercuryworkshop/scramjet-controller/path');
const target=new URL('../public/browser-lab/vendor/',import.meta.url);

await mkdir(target,{recursive:true});
for(const [folder,name] of [
 [scramjetPath,'scramjet.js'],
 [scramjetPath,'scramjet.wasm'],
 [controllerPath,'controller.api.js'],
 [controllerPath,'controller.sw.js'],
 [controllerPath,'controller.inject.js']
]){
 const src=join(folder,name);
 if(!(await stat(src)).size)throw Error('Empty Scramjet asset: '+name);
 await copyFile(src,new URL(name,target));
}
console.log('Scramjet 2.1.0 runtime assets copied');
