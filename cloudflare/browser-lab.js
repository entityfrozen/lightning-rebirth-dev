// A smoke test on an isolated preview hostname, never the signed-in Chroma origin.
export const LAB_HOST='browser-chroma-staging.perissological.workers.dev';
const upstream='https://example.com/';
const labPath='/browser-lab/';
const headers={
 'Cache-Control':'no-store',
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; frame-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

export async function browserLab(req,assets,fetcher=fetch){
 const url=new URL(req.url);
 if(url.hostname!==LAB_HOST)return new Response('Not found',{status:404});
 if(req.method!=='GET')return new Response('Method not allowed',{status:405,headers});
 if(url.pathname===labPath+'fixture'){
  if(url.search)return new Response('Not found',{status:404,headers});
  try{
   const response=await fetcher(upstream,{redirect:'error',headers:{Accept:'text/html'}});
   if(!response.ok||!response.headers.get('content-type')?.startsWith('text/html'))throw Error('Invalid fixture');
   const body=await response.text();
   if(body.length>64000)throw Error('Fixture too large');
   return Response.json({body,status:response.status,statusText:response.statusText,headers:[['content-type','text/html; charset=utf-8']]},{headers});
  }catch{return new Response('Fixture unavailable',{status:502,headers});}
 }
 if(url.pathname==='/')return Response.redirect(new URL(labPath+'index.html',url),302);
 if(!/^\/browser-lab\/(?:index\.html|lab\.js|sw\.js|vendor\/(?:scramjet\.js|scramjet\.wasm|controller\.(?:api|sw|inject)\.js))$/.test(url.pathname)){
  return new Response('Not found',{status:404,headers});
 }
 const response=await assets.fetch(req);
 const h=new Headers(response.headers);
 for(const [key,value] of Object.entries(headers))h.set(key,value);
 h.delete('Set-Cookie');
 if(url.pathname===labPath+'sw.js')h.set('Service-Worker-Allowed',labPath);
 return new Response(response.body,{status:response.status,headers:h});
}
