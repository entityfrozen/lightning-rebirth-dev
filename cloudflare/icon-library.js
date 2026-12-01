const origin='https://api.iconify.design';
const pageSize=16;
const validIcon=id=>typeof id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)&&id.length<=100;
async function boundedResponse(response,max){
 if(!response.ok||Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw Error('Icon library unavailable.');}
 const reader=response.body?.getReader();if(!reader)throw Error('Empty icon library response.');
 const decoder=new TextDecoder();let size=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('Icon library response too large.');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
}
async function request(url,fetcher,max,signal){
 const result=await fetcher(url.href,{redirect:'error',signal,headers:{Accept:'application/json, image/svg+xml'}});
 return boundedResponse(result,max);
}
export async function browseIcons({query='',category='brands',offset=0},fetcher=fetch){
 if(typeof query!=='string'||query.length>80||!['brands','all'].includes(category)||!Number.isInteger(offset)||offset<0||offset>5000)throw Error('Invalid icon search.');
 const term=query.trim(),signal=AbortSignal.timeout(12000);
 let ids,more;
 if(!term&&category==='brands'){
  const url=new URL('/collection',origin);url.searchParams.set('prefix','simple-icons');
  const data=JSON.parse(await request(url,fetcher,512*1024,signal));
  const names=[...(Array.isArray(data.uncategorized)?data.uncategorized:[]),...Object.values(data.categories||{}).filter(Array.isArray).flat()];
  const all=[...new Set(names.filter(x=>typeof x==='string').map(x=>'simple-icons:'+x).filter(validIcon))].sort();
  ids=all.slice(offset,offset+pageSize);more=offset+pageSize<all.length;
 }else{
  const url=new URL('/search',origin);url.searchParams.set('query',term||'star');url.searchParams.set('limit','32');url.searchParams.set('start',String(offset));if(category==='brands')url.searchParams.set('prefix','simple-icons');
  const data=JSON.parse(await request(url,fetcher,256*1024,signal));
  const all=Array.isArray(data.icons)?data.icons.filter(validIcon):[];
  ids=all.slice(0,pageSize);more=all.length>pageSize;
 }
 // Return bounded SVGs as image-only data URLs, never inline markup or navigable URLs.
 // The client rasterizes the chosen preview into a PNG before persisting it.
 const icons=[];
 for(let i=0;i<ids.length;i+=4){
  const batch=await Promise.all(ids.slice(i,i+4).map(async id=>{
   try{
    const [prefix,name]=id.split(':'),url=new URL('/'+prefix+'/'+name+'.svg',origin);url.searchParams.set('width','64');url.searchParams.set('height','64');url.searchParams.set('color','#b6b9cb');
    const svg=await request(url,fetcher,48*1024,signal);
    if(!/^\s*<svg\b/i.test(svg)||/<(?:script|foreignObject|iframe|object|embed|image|use|style)\b|\son[a-z]+\s*=|(?:href|src)\s*=|url\s*\(/i.test(svg))return null;
    return {id,preview:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')};
   }catch{return null;}
  }));
  icons.push(...batch.filter(Boolean));
 }
 if(ids.length&&!icons.length)throw Error('Icon previews unavailable. Try again.');
 return {icons,next:more?offset+pageSize:null};
}
export async function iconLibraryRoute(req,env,url,user,{reply,fail,body,limited}){
 if(url.pathname!=='/api/account/icon-library')return null;
 if(!user)return fail(401,'Sign in required');
 if(req.method!=='POST')return fail(405,'Method not allowed');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 let input;try{input=await body(req,2048);}catch(e){return fail(400,e.message);}
 if(typeof input.query!=='string'||input.query.length>80||!['brands','all'].includes(input.category)||!Number.isInteger(input.offset)||input.offset<0||input.offset>5000)return fail(400,'Invalid icon search.');
 if(await limited(env.DB,req,'icon-library:'+user.id,30))return fail(429,'Too many icon searches. Try again later.');
 try{return reply(200,await browseIcons(input));}catch{return fail(502,'Icon library unavailable. Try again or upload a PNG.');}
}
