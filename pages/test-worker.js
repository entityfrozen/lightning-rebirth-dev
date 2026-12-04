import app from '../cloudflare/worker.js';
// Test Pages never forwards credentials or requests to the production Worker.
const origin='https://chroma-9gn.pages.dev';
const fail=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 if(url.origin!==origin)return fail(403,'Use the Chroma 1.2 testing address.');
 if(!['GET','HEAD','POST'].includes(request.method))return fail(405,'Method not allowed.');
 if(request.method==='POST'&&request.headers.get('origin')!==origin)return fail(403,'Invalid origin.');
 if(url.pathname.startsWith('/api/browser/'))return fail(503,'Browser is not available in the isolated 1.2 test environment.');
 if(!env.TEST_DB)return fail(503,'Test database unavailable.');
 if(url.pathname==='/api/health'&&request.method==='GET'){
  try{await env.TEST_DB.prepare('SELECT id FROM accounts LIMIT 1').first();return Response.json({ok:true,mode:'v1.2-test',authEnabled:true,browserHost:'disabled'},{headers:{'Cache-Control':'no-store'}});}catch{return fail(503,'Test database unavailable.');}
 }
 return app.fetch(request,{DB:env.TEST_DB,ASSETS:env.ASSETS,AUTH_ENABLED:'true',CHROMA_V12_TEST:'true'});
}};
