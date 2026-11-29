const origin='http://chroma-vanillia.railway.internal:8080';
export const approvedAddress='https://example.com/';
export function allowedAddress(raw){
 try{return new URL(raw).href===approvedAddress;}catch{return false;}
}
export async function readPreview(raw,request=fetch){
 if(!allowedAddress(raw))return {status:403,error:'This site is not enabled for embedded browsing.'};
 try{
  const response=await request(origin+'/test',{redirect:'error',signal:AbortSignal.timeout(12000),headers:{accept:'text/html'}});
  if(!response.ok||!response.headers.get('content-type')?.startsWith('text/html'))throw Error('Invalid document');
  const reader=response.body.getReader(),chunks=[];let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>131072)throw Error('Document too large');chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  const html=Buffer.concat(chunks).toString('utf8');
  // The fixed test page is rendered as passive content, not executable third-party HTML.
  const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,2000);
  const title=plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'Example Domain');
  const paragraphs=[...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].slice(0,12).map(m=>plain(m[1])).filter(Boolean);
  if(!paragraphs.length)throw Error('Empty document');
  return {status:200,url:approvedAddress,title,paragraphs};
 }catch{return {status:502,error:'The approved page could not be loaded. Try refreshing.'};}
}
