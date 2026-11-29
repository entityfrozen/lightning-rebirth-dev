const origin='https://chromasite.alwaysdata.net';
const reads=new Set(['/api/me','/api/health','/api/privacy/gallery','/api/admin/accounts','/api/admin/accounts/pending']);
const writes=new Set(['/api/login','/api/register','/api/logout','/api/admin/accounts/decision','/api/admin/accounts/update','/api/admin/privacy/gallery']);
const json=(status,error)=>new Response(JSON.stringify({error}),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'}});
export default {
 async fetch(request,env){
  const url=new URL(request.url),p=url.pathname;
  if(!p.startsWith('/api/'))return env.ASSETS.fetch(request);
  const read=request.method==='GET'&&(reads.has(p)||/^\/api\/privacy\/image\/[a-f0-9]{24}$/.test(p));
  const write=request.method==='POST'&&writes.has(p);
  if(!read&&!write)return json(404,'Not available on this frontend');
  if(write&&request.headers.get('origin')!==url.origin)return json(403,'Invalid origin');
  if(write&&!request.headers.get('content-type')?.startsWith('application/json'))return json(415,'JSON required');
  const headers=new Headers();
  for(const name of ['cookie','content-type','accept']){const value=request.headers.get(name);if(value)headers.set(name,value);}
  if(write)headers.set('origin',origin);
  try{
   const upstream=await fetch(origin+p,{method:request.method,headers,body:write?request.body:undefined,redirect:'manual',cache:'no-store'});
   if(upstream.status>=300&&upstream.status<400)return json(502,'Unexpected account server redirect');
   const out=new Headers();
   for(const name of ['content-type','content-security-policy','x-content-type-options']){const value=upstream.headers.get(name);if(value)out.set(name,value);}
   for(const cookie of upstream.headers.getSetCookie()){
    if(!/^lightning_(?:embed_)?session=/.test(cookie))continue;
    let safe=cookie.replace(/;\s*domain=[^;]*/gi,'');
    if(!/;\s*secure(?:;|$)/i.test(safe))safe+='; Secure';
    out.append('set-cookie',safe);
   }
   out.set('cache-control','private, no-store');out.set('x-content-type-options','nosniff');out.set('referrer-policy','no-referrer');
   return new Response(upstream.body,{status:upstream.status,headers:out});
  }catch{return json(502,'Chroma account server unavailable');}
 }
};
