import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const videos=[
 {name:'default.mp4',count:17,size:2221152,sha:'012a3efa69261070c3be57cb88bfa5860717d8cf8d461b5a74f2988649bd09df'},
 {name:'default-blur.mp4',count:1,size:104285,sha:'f84436e49171fb7636d12abbcf512d96cb20be78eacaa0a081cac0bbc8779806'}
];
await mkdir(new URL('public/assets/',root),{recursive:true});
for(const {name,count,size,sha} of videos){
 const target=new URL('public/assets/'+name,root);
 const valid=bytes=>bytes.length===size&&createHash('sha256').update(bytes).digest('hex')===sha;
 const existing=await readFile(target).catch(()=>null);
 if(existing&&valid(existing)){console.log(name+' verified');continue;}
 const parts=await Promise.all(Array.from({length:count},(_,i)=>readFile(new URL('media/'+name+'.'+String(i).padStart(2,'0')+'.part',root))));
 const data=Buffer.concat(parts);
 if(!valid(data))throw Error('Original video hash mismatch: '+name);
 await writeFile(target,data);
 console.log(name+' reconstructed and verified');
}
