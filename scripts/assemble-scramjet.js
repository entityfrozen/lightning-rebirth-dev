import {mkdir,copyFile,readFile,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {createHash} from 'node:crypto';

const require=createRequire(import.meta.url);
const expected={
 '@mercuryworkshop/scramjet':'2.1.0',
 '@mercuryworkshop/scramjet-controller':'0.1.0'
};
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));

async function installedPackage(name){
 let folder=dirname(require.resolve(name+'/path'));
 while(true){
  let manifest;
  try{manifest=JSON.parse(await readFile(join(folder,'package.json'),'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;}
  if(manifest?.name===name)return {folder,manifest};
  const parent=dirname(folder);
  if(parent===folder)throw Error('Cannot locate installed package: '+name);
  folder=parent;
 }
}
for(const [name,version] of Object.entries(expected)){
 if(pkg.dependencies[name]!==version)throw Error('Unexpected declared version: '+name);
 const {folder,manifest}=await installedPackage(name);
 if(manifest.version!==version)throw Error(name+' installed '+manifest.version+', expected '+version);
 const resolveDependency=createRequire(join(folder,'package.json'));
 for(const dependency of Object.keys(manifest.dependencies??{})){
  try{resolveDependency.resolve(dependency);}
  catch{throw Error(name+' dependency missing or not resolvable: '+dependency);}
 }
 console.log(name+' '+manifest.version+' installed');
}
const {scramjetPath}=require('@mercuryworkshop/scramjet/path');
const {controllerPath}=require('@mercuryworkshop/scramjet-controller/path');
const target=new URL('../public/browser-lab/vendor/',import.meta.url);
const assets=[
 [scramjetPath,'scramjet.js'],
 [scramjetPath,'scramjet.wasm'],
 [controllerPath,'controller.api.js'],
 [controllerPath,'controller.sw.js'],
 [controllerPath,'controller.inject.js']
];
const validated=[];
for(const [folder,name] of assets){
 const src=join(folder,name);
 if(!(await stat(src)).isFile())throw Error('Not a runtime file: '+name);
 const bytes=await readFile(src);
 if(!bytes.length)throw Error('Empty Scramjet asset: '+name);
 if(name.endsWith('.wasm')&&!bytes.subarray(0,8).equals(Buffer.from([0,97,115,109,1,0,0,0])))throw Error('Invalid WebAssembly runtime');
 if(name.endsWith('.js')&&/^\s*<!doctype html|^\s*<html\b/i.test(bytes.toString('utf8',0,256)))throw Error('HTML returned instead of script: '+name);
 validated.push({src,name,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
await mkdir(target,{recursive:true});
for(const asset of validated){
 await copyFile(asset.src,new URL(asset.name,target));
 const copied=await readFile(new URL(asset.name,target));
 if(createHash('sha256').update(copied).digest('hex')!==asset.sha256)throw Error('Asset copy failed: '+asset.name);
 console.log(asset.name+' '+asset.size+' bytes sha256='+asset.sha256);
}
console.log('Scramjet runtime dependency and asset checks passed');
