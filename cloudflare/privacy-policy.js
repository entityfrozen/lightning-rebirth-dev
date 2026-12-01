import {audit} from './admin.js';
const schema="CREATE TABLE IF NOT EXISTS chroma_privacy_policy (singleton INTEGER PRIMARY KEY CHECK(singleton=1),enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),shared INTEGER NOT NULL CHECK(shared IN (0,1)))";
export async function privacyPolicy(db){
 await db.prepare(schema).run();
 const row=await db.prepare('SELECT enabled,shared FROM chroma_privacy_policy WHERE singleton=1').first();
 return {configured:!!row,enabled:row?.enabled===1,shareGallery:row?.shared===1};
}
export async function privacyPolicyRoute(req,env,url,user,{reply,fail,body,limited}){
 const admin=url.pathname==='/api/admin/privacy/policy';
 if(!admin&&url.pathname!=='/api/privacy/policy')return null;
 if(!user)return fail(401,'Sign in required');
 if(admin&&user.role!=='admin')return fail(403,'Administrator required');
 if(req.method==='GET')return reply(200,await privacyPolicy(env.DB));
 if(req.method!=='POST'||!admin)return fail(405,'Method not allowed');
 if(req.headers.get('origin')!==url.origin)return fail(403,'Invalid origin');
 let input;try{input=await body(req,1024);}catch(e){return fail(400,e.message);}
 if(typeof input.enabled!=='boolean'||typeof input.shareGallery!=='boolean')return fail(400,'Choose a privacy default and gallery visibility.');
 if(await limited(env.DB,req,'privacy-policy:'+user.id,30))return fail(429,'Try again later');
 await privacyPolicy(env.DB);
 await env.DB.prepare('INSERT INTO chroma_privacy_policy(singleton,enabled,shared) VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET enabled=excluded.enabled,shared=excluded.shared').bind(input.enabled?1:0,input.shareGallery?1:0).run();
 await audit(env.DB,user.username,'privacy.default',(input.enabled?'on':'off')+'; gallery '+(input.shareGallery?'shared':'private'));
 return reply(200,await privacyPolicy(env.DB));
}
