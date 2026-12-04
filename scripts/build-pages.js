import {cp,mkdir,rm,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import './assemble-media.js';
import './assemble-games.js';
const output=new URL('../pages-dist/',import.meta.url);
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
const source=new URL('../public/',import.meta.url);
const excluded=/^(?:browser-runtime|browser-v2|uv|wisp|baremux|libcurl|epoxy|assets\/(?:scramjet2|scramjet|ultraviolet))(?:\/|$)/;
await cp(source,output,{recursive:true,filter:path=>!excluded.test(path.replace(source.pathname,''))});
// Bundle the app's normal browser entry, not the API or isolated runtime.
const result=await build({
 configFile:false,
 root:fileURLToPath(new URL('../',import.meta.url)),
 publicDir:false,
 build:{
  write:false,
  lib:{entry:fileURLToPath(new URL('app.js',source)),formats:['es'],fileName:()=> 'chroma.js'},
  minify:true,
  sourcemap:false,
  rolldownOptions:{output:{codeSplitting:false}}
 }
});
const files=(Array.isArray(result)?result:[result]).flatMap(item=>item.output||[]);
const chunks=files.filter(file=>file.type==='chunk');
if(chunks.length!==1||files.length!==1||chunks[0].imports.length||chunks[0].dynamicImports.length)throw Error('Expected one self-contained Chroma app JavaScript bundle');
const code=chunks[0].code;
const hash=createHash('sha256').update(code).digest('hex').slice(0,12);
const filename='assets/chroma-'+hash+'.js';
await mkdir(new URL('assets/',output),{recursive:true});
await writeFile(new URL(filename,output),code);
execFileSync(process.execPath,['--check',fileURLToPath(new URL(filename,output))],{stdio:'inherit'});
const index=new URL('index.html',output);
const html=await readFile(index,'utf8');
const entry='<script type="module" src="/app.js"></script>';
if(!html.includes(entry))throw Error('Chroma HTML entry point changed');
await writeFile(index,html.replace(entry,'<script type="module" src="/'+filename+'"></script>'));
console.log('Chroma app bundle: '+filename+' ('+Buffer.byteLength(code)+' bytes)');
await cp(new URL('../pages/worker.js',import.meta.url),new URL('_worker.js',output));
await writeFile(new URL('_routes.json',output),JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
await writeFile(new URL('_redirects',output),'/login / 302\n');
execFileSync(process.execPath,['--check',new URL('_worker.js',output).pathname],{stdio:'inherit'});
console.log('Pages frontend assembled; API and browser services remain on their existing Workers.');
