// Private, operator-configured catalog services. No arbitrary URL forwarding.
const types={
 games:{env:'GAMES_API',list:'games'},
 movies:{env:'MOVIES_API',list:'titles'},
 music:{env:'MUSIC_API',list:'tracks'}
};
const str=(value,max=240)=>typeof value==='string'?value.slice(0,max):'';
function officialMusic(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;
 if(['open.spotify.com','music.apple.com','soundcloud.com','www.youtube.com','music.youtube.com','youtu.be'].includes(u.hostname))return u.href;}catch{}
 return null;
}
export function catalogEntry(kind,row){
 if(!row||typeof row!=='object'||!str(row.name))return null;
 const common={name:str(row.name),id:str(row.id),description:str(row.description,1000)};
 if(kind==='games')return {...common,source:str(row.ref).split(':')[0],detail:str(row.category)};
 if(kind==='movies')return {...common,source:str(row.source),detail:[str(row.year),str(row.type),str(row.rating)].filter(Boolean).join(' · '),url:/^tt\d+$/.test(row.id)?'https://www.imdb.com/title/'+row.id+'/':null};
 return {...common,source:str(row.source),detail:Array.isArray(row.artists)?row.artists.filter(x=>typeof x==='string').join(', ').slice(0,240):'',url:officialMusic(row.url)};
}
export async function searchCatalog(kind,query,env=process.env,request=fetch){
 const spec=types[kind];if(!spec)return {status:404,error:'Unknown catalog'};
 const q=str(query,120).trim();if(!q)return {status:400,error:'Enter a search term'};
 const base=env[spec.env+'_URL'];if(!base)return {status:503,error:'This catalog service is not configured yet.'};
 try{
  const upstream=new URL(base);
  if(!['http:','https:'].includes(upstream.protocol)||upstream.username||upstream.password||upstream.search||upstream.hash)throw Error('Invalid catalog URL');
  const target=new URL('/v1/search/',upstream);target.searchParams.set('q',q);target.searchParams.set('limit','20');
  const token=env[spec.env+'_TOKEN'];
  const response=await request(target,{headers:{accept:'application/json',...(token?{'x-api-key':token}:{})},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw Error('Catalog request failed');
  const reader=response.body.getReader();const parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024*1024)throw Error('Catalog response too large');parts.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const data=JSON.parse(Buffer.concat(parts).toString('utf8'));const rows=data[spec.list];if(!Array.isArray(rows))throw Error('Invalid catalog response');
  return {status:200,items:rows.slice(0,40).map(row=>catalogEntry(kind,row)).filter(Boolean)};
 }catch{return {status:502,error:'The catalog service is unavailable.'};}
}
