import {isExternalEmbed} from './embed-context.js';
import {prismLines,normalizeAttachment,MAX_DOCUMENT_BYTES} from './prism-workspace.js';

export async function readPrismDocument(file){
 if(!file||file.size>MAX_DOCUMENT_BYTES)throw Error('Choose a text document under 64 KiB.');
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
 catch{throw Error('Choose a UTF-8 text document.');}
 return normalizeAttachment({name:file.name,text});
}
export async function requestPrism(payload,{signal,onDelta=()=>{},onSources=()=>{}}={}){
 const response=await fetch('/api/ai',{method:'POST',credentials:'same-origin',signal,headers:{'Content-Type':'application/json',...(isExternalEmbed()?{'X-Chroma-Embed':'1'}:{})},body:JSON.stringify({...payload,stream:true})});
 if(!response.ok){
  let message='Prism request failed.';
  try{message=(await response.json()).error||message;}catch{}
  throw Object.assign(Error(message),{status:response.status});
 }
 if(!response.headers.get('content-type')?.includes('application/x-ndjson'))return response.json();
 for await(const line of prismLines(response.body,2*1024*1024)){
  if(!line.trim())continue;
  const event=JSON.parse(line);
  if(event.type==='delta'&&typeof event.text==='string')onDelta(event.text);
  else if(event.type==='sources')onSources(event.sources||[]);
  else if(event.type==='error')throw Object.assign(Error(event.error||'Prism request failed.'),{status:event.status});
  else if(event.type==='done')return event.result;
 }
 throw Error('The connection ended before Prism confirmed the saved answer.');
}
