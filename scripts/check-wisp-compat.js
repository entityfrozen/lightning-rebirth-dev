import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

const expected=new Map([
 ['@mercuryworkshop/wisp-js','0.4.1'],
 ['@mercuryworkshop/proxy-transports','1.0.2'],
 ['@mercuryworkshop/libcurl-transport','2.0.6'],
 ['@mercuryworkshop/epoxy-transport','3.0.2'],
 ['@mercuryworkshop/scramjet-utils','0.0.3']
]);

async function readManifest(name){
 const entry=import.meta.resolve(name);
 if(!entry.startsWith('file:'))throw Error('Expected a local package: '+name);
 let dir=dirname(new URL(entry).pathname);
 while(true){
  let manifest;
  try{manifest=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;}
  if(manifest?.name===name)return manifest;
  const parent=dirname(dir);
  if(parent===dir)throw Error('Package manifest not found: '+name);
  dir=parent;
 }
}
for(const [name,version] of expected){
 const manifest=await readManifest(name);
 if(manifest.version!==version)throw Error(name+': expected '+version+', got '+manifest.version);
 console.log(name+' '+version+' verified');
}
const serverEntry=import.meta.resolve('@mercuryworkshop/wisp-js/server');
if(!serverEntry.startsWith('file:'))throw Error('Wisp server package is not locally available');
console.log('Wisp server entry point resolved; no sockets opened.');
console.log('This is a package compatibility check, not a network integration test.');
