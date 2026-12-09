import {cp,mkdir,rm,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {isBuiltin} from 'node:module';
import {createHash} from 'node:crypto';
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import './assemble-media.js';
import './assemble-games.js';
// Catch unbalanced browser modules before the bundler runs.
for(const path of ['public/apps.js','public/owner-armory.js','public/armory-rules.js','public/stockfish-engine.js','public/quad.js','cloudflare/rooms-v2.js'])execFileSync(process.execPath,['--check',fileURLToPath(new URL('../'+path,import.meta.url))],{stdio:'inherit'});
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
// Only the explicitly selected test build includes a standalone server bundle.
if(process.env.CHROMA_V12_TEST_BUILD==='true'){
 const server=await build({
  configFile:false,publicDir:false,root:fileURLToPath(new URL('../',import.meta.url)),
  ssr:{noExternal:true,target:'webworker'},
  plugins:[{
   name:'disable-test-browser-transport',
   resolveId(id,importer){if(id==='./interstellar-wisp.js'&&importer?.endsWith('/cloudflare/browser-runtime.js'))return '\0test-wisp-disabled';},
   load(id){if(id==='\0test-wisp-disabled')return "export async function handleWispUpgrade(){return new Response('Browser disabled in testing',{status:503});}";}
  }],
  build:{ssr:fileURLToPath(new URL('../pages/test-worker.js',import.meta.url)),write:false,minify:false,sourcemap:false,
   rolldownOptions:{external:id=>isBuiltin(id)||id.startsWith('cloudflare:'),output:{codeSplitting:false,format:'es'}}}
 });
 const outputs=(Array.isArray(server)?server:[server]).flatMap(x=>x.output||[]);
 const worker=outputs.find(x=>x.type==='chunk'&&x.isEntry);
 const unexpected=worker?.imports.filter(id=>!isBuiltin(id)&&!id.startsWith('cloudflare:'))||[];
 console.log('Worker output:',JSON.stringify(outputs.map(file=>({name:file.fileName,type:file.type,entry:file.isEntry,imports:file.imports,dynamicImports:file.dynamicImports}))));
 if(!worker||outputs.filter(file=>file.type==='chunk').length!==1||worker.dynamicImports.some(id=>id!=='cloudflare:sockets')||unexpected.length)throw Error('Unexpected test Worker dependencies: '+unexpected.join(', '));
 // License and metadata assets are not executable dependencies.
 // The test site never serves browser endpoints. Fail closed if the
 // shared server's optional socket loader is reached anyway.
 const serverCode=worker.code.replace(/import\s*\(\s*(['"])cloudflare:sockets\1\s*\)/g,"Promise.reject(new Error('Browser transport disabled in testing'))");
 if(serverCode.includes('cloudflare:sockets'))throw Error('Unresolved socket dependency in test Worker');
 await writeFile(new URL('_worker.js',output),serverCode);
 console.log('Isolated 1.2 test API bundled');
}else await cp(new URL('../pages/worker.js',import.meta.url),new URL('_worker.js',output));
await writeFile(new URL('_routes.json',output),JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
await writeFile(new URL('_redirects',output),'/login / 302\n');
execFileSync(process.execPath,['--check',new URL('_worker.js',output).pathname],{stdio:'inherit'});
console.log('Pages frontend assembled; API and browser services remain on their existing Workers.');
