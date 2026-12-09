import {mkdirSync,copyFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
const require=createRequire(import.meta.url);
const root=resolve(dirname(require.resolve('chess.js')),'../..');
mkdirSync('public/assets/games',{recursive:true});
copyFileSync(resolve(root,'dist/esm/chess.js'),'public/assets/games/chess.js');
copyFileSync(resolve(root,'LICENSE'),'public/assets/games/chess-LICENSE.txt');

import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const engineFiles={
 'stockfish-19-lite-single.js':'ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a',
 'stockfish-19-lite-single.wasm':'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de'
};
for(const [name,expected] of Object.entries(engineFiles)){
 const destination=new URL('../public/assets/games/'+name,import.meta.url);
 const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
 let bytes;try{bytes=await readFile(destination);}catch{}
 if(!bytes||digest(bytes)!==expected){
  let error;
  for(let attempt=0;attempt<3;attempt++){
   try{const response=await fetch('https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/'+name,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('HTTP '+response.status);bytes=Buffer.from(await response.arrayBuffer());if(digest(bytes)!==expected)throw Error('Stockfish checksum mismatch');await writeFile(destination,bytes);error=null;break;}catch(e){error=e;}
  }
  if(error)throw Error('Could not assemble '+name+': '+error.message);
 }
}
