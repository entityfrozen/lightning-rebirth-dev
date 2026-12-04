// Only same-origin API requests reach the existing application service.
const productionOrigins=new Set(['https://chroma-9gn.pages.dev','https://technowoglydocs.pages.dev']);
const fail=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 if(!productionOrigins.has(url.origin))return fail(403,'Use the production Chroma address.');
 if(url.pathname==='/api/browser/consume')return fail(404,'Not found');
 if(!['GET','HEAD','POST'].includes(request.method))return fail(405,'Method not allowed');
 if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 if(!env.CHROMA_APP)return fail(503,'Chroma API unavailable');
 // Preserve the Pages URL, cookies, and original Origin for backend CSRF
 // validation. Cookies returned by the API remain host-only on Pages.
 try{return await env.CHROMA_APP.fetch(request);}catch{return fail(503,'Chroma API unavailable');}
}};
