import http from 'node:http';
import {galleryState,galleryView,changeGallery,decodeImage} from './privacy-gallery.js';
import {socialApi} from './social.js';
import {readPreview} from './browser-preview.js';
import {readFile,mkdir,writeFile,rename,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const publicDir=path.join(root,'public');
const dataDir=path.resolve(root,process.env.BOLT_DATA_DIR||process.env.RAILWAY_VOLUME_MOUNT_PATH||(process.env.LIGHTNING_DATA_FILE?path.dirname(process.env.LIGHTNING_DATA_FILE):'data'));
const store=path.resolve(root,process.env.LIGHTNING_DATA_FILE||path.join(dataDir,'store.json'));
if(process.env.RAILWAY_VOLUME_MOUNT_PATH){
 const volume=path.resolve(root,process.env.RAILWAY_VOLUME_MOUNT_PATH);
 if(!store.startsWith(volume+path.sep))throw Error('Account store must be on the attached volume');
}
const hash=value=>createHash('sha256').update(value).digest('hex');
const id=()=>randomBytes(12).toString('hex');
const active=u=>!!u&&u.enabled!==false&&u.approved!==false&&u.reviewStatus!=='rejected'&&(!u.expiresAt||Number(u.expiresAt)>Date.now());
const roles=['user','support_agent','moderator','community_manager','account_manager','admin'];
const publicUser=u=>u?{id:u.id,username:u.username,role:u.role||'user',joinedAt:u.joinedAt}:null;
let db;
try{db=JSON.parse(await readFile(store,'utf8'));if(!Array.isArray(db.users)||!Array.isArray(db.sessions))throw Error('Invalid account store');}
catch(e){if(e.code!=='ENOENT'||process.env.RAILWAY_VOLUME_MOUNT_PATH||process.env.LIGHTNING_DATA_FILE)throw e;db={users:[],sessions:[],messages:[],drops:[]};}
let writes=Promise.resolve();
function persist(){const contents=JSON.stringify(db,null,2);writes=writes.catch(()=>{}).then(async()=>{await mkdir(path.dirname(store),{recursive:true});const temp=store+'.tmp';await writeFile(temp,contents,{mode:0o600});await rename(temp,store)});return writes;}
const accountRecord=u=>({...publicUser(u),enabled:u.enabled!==false,approved:u.approved!==false,status:u.reviewStatus||'approved',active:active(u)});
function tokens(req){return (req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>/^(lightning_session|lightning_embed_session)=/.test(v)).map(v=>v.slice(v.indexOf('=')+1));}
function account(req){for(const token of tokens(req)){const session=db.sessions.find(s=>s.hash===hash(token)&&s.expires>Date.now());const u=db.users.find(u=>u.id===session?.userId);if(active(u))return u;}return null;}
function passwordOK(u,password){try{if(typeof password!=='string'||password.length>128)return false;const [salt,hex]=u.passwordHash?.startsWith('scrypt$')?u.passwordHash.split('$').slice(1):[u.salt,u.hash];const expected=Buffer.from(hex,'hex');return expected.length===64&&timingSafeEqual(expected,scryptSync(password,salt,64));}catch{return false;}}
const attempts=new Map();
function limited(req,action,max){const key=(req.socket.remoteAddress||'')+action,now=Date.now();const arr=(attempts.get(key)||[]).filter(t=>now-t<600000);arr.push(now);attempts.set(key,arr);return arr.length>max;}
function reply(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
const fail=(res,status,error)=>reply(res,status,{error});
async function body(req,max=16000){if(!req.headers['content-type']?.startsWith('application/json'))throw Error('JSON required');let text='';for await(const chunk of req){text+=chunk;if(text.length>max)throw Error('Request too large');}const data=JSON.parse(text||'{}');if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid request');return data;}
async function api(req,res,url){
 const u=account(req),p=url.pathname,m=req.method;
 if(await socialApi({req,res,url,u,db,persist,reply,fail,body,id}))return;
 if(m==='GET'&&p==='/api/me')return reply(res,200,{user:publicUser(u)});
 if(m==='GET'&&p==='/api/health')return reply(res,200,{ok:true});
 if(m==='GET'&&p==='/api/privacy/gallery'){
  if(!u)return fail(res,401,'Sign in required');
  return reply(res,200,galleryView(db,u.role==='admin'));
 }
 if(m==='GET'&&/^\/api\/privacy\/image\/[a-f0-9]{24}$/.test(p)){
  if(!u)return fail(res,401,'Sign in required');
  const gallery=galleryState(db),image=gallery.images.find(x=>x.id===p.split('/').at(-1));
  if(!image||(u.role!=='admin'&&gallery.selected!==image.id))return fail(res,404,'Image not found');
  const {type,bytes}=decodeImage(image.data);
  res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});
  return res.end(bytes);
 }
 if(m==='GET'&&p==='/api/browser/document'){
  if(!u)return fail(res,401,'Sign in required');
  if(limited(req,'browser-document:'+u.id,30))return fail(res,429,'Too many requests. Try again later.');
  const {status,...data}=await readPreview(url.searchParams.get('url'));
  return reply(res,status,data);
 }
 if(m==='GET'&&p==='/api/browser/status'){
  if(!u)return fail(res,401,'Sign in required');
  if(limited(req,'browser-status:'+u.id,15))return fail(res,429,'Try again later');
  try{
   const base='http://chroma-vanillia.railway.internal:8080';
   const health=await fetch(base+'/health',{redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!health.ok)throw Error('Backend unavailable');
   const info=await health.json();
   if(info.status!=='ok'||info.version!=='0.4.0')throw Error('Unexpected backend version');
   return reply(res,200,{ready:true,version:info.version,mode:'restricted test'});
  }catch{return reply(res,503,{error:'VanilliaPXY is not ready yet.'});}
 }
 if(m==='GET'&&p==='/api/admin/accounts'){
  if(!u||u.role!=='admin')return fail(res,403,'Not authorized');
  return reply(res,200,{accounts:db.users.map(accountRecord),roles});
 }
 if(m==='GET'&&p==='/api/admin/accounts/pending'){
  if(!u||!['admin','account_manager'].includes(u.role))return fail(res,403,'Not authorized');
  return reply(res,200,{accounts:db.users.filter(x=>x.approved===false&&x.reviewStatus!=='rejected'&&(!x.role||x.role==='user')).map(publicUser)});
 }
 if(m!=='POST')return fail(res,404,'Not found');
 const origin=req.headers.origin;if(origin&&origin!==`https://${req.headers.host}`&&origin!==`http://${req.headers.host}`)return fail(res,403,'Invalid origin');
 if(p==='/api/admin/privacy/gallery'){
  if(!u||u.role!=='admin')return fail(res,403,'Administrator required');
  if(limited(req,'privacy-gallery:'+u.id,30))return fail(res,429,'Try again later');
  let result;try{const input=await body(req,710000);result=changeGallery(db,input);}catch(e){return fail(res,400,e.message);}
  await persist();return reply(res,200,result);
 }
 let b;try{b=await body(req)}catch(e){return fail(res,400,e.message)}
 if(p==='/api/register'){
  if(limited(req,'register',7))return fail(res,429,'Try again later');
  const name=typeof b.username==='string'?b.username.trim():'';
  if(!/^[a-zA-Z0-9_]{3,20}$/.test(name)||typeof b.password!=='string'||b.password.length<8||b.password.length>128)return fail(res,400,'Use 3–20 letters, numbers or underscores and an 8–128 character password.');
  if(db.users.some(x=>x.username.toLowerCase()===name.toLowerCase()))return fail(res,409,'Username is taken');
  const salt=randomBytes(16).toString('hex');db.users.push({id:id(),username:name,salt,hash:scryptSync(b.password,salt,64).toString('hex'),joinedAt:new Date().toISOString(),role:'user',enabled:true,approved:false,reviewStatus:'pending'});await persist();return reply(res,202,{ok:true,status:'pending'});
 }
 if(p==='/api/login'){
  if(limited(req,'login',15))return fail(res,429,'Try again later');
  const name=typeof b.username==='string'?b.username.trim().toLowerCase():'';const found=db.users.find(x=>x.username.toLowerCase()===name);
  if(!found||!passwordOK(found,b.password))return fail(res,401,'Incorrect username or password');
  if(!active(found))return fail(res,403,found.approved===false?'Account is awaiting approval or was declined.':'Account is disabled or expired.');
  const token=randomBytes(32).toString('base64url');db.sessions=db.sessions.filter(s=>s.expires>Date.now());db.sessions.push({hash:hash(token),userId:found.id,expires:Date.now()+2592000000});await persist();res.setHeader('Set-Cookie',`lightning_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${req.headers['x-forwarded-proto']==='https'||req.socket.encrypted?'; Secure':''}`);return reply(res,200,{user:publicUser(found)});
 }
 if(p==='/api/logout'){const revoked=new Set(tokens(req).map(hash));db.sessions=db.sessions.filter(s=>!revoked.has(s.hash));await persist();res.setHeader('Set-Cookie',['lightning_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0','lightning_embed_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0']);return reply(res,200,{ok:true});}
 if(p==='/api/admin/accounts/decision'){
  if(!u||!['admin','account_manager'].includes(u.role))return fail(res,403,'Not authorized');
  const target=db.users.find(x=>x.id===b.id&&x.approved===false&&x.reviewStatus!=='rejected');if(!target)return fail(res,404,'Pending account not found');
  if(target.role&&target.role!=='user')return fail(res,403,'Staff accounts require separate review');
  if(!['approve','reject'].includes(b.action))return fail(res,400,'Invalid decision');
  target.approved=b.action==='approve';target.reviewStatus=target.approved?'approved':'rejected';target.reviewedAt=new Date().toISOString();target.reviewedBy=u.id;if(!target.approved)db.sessions=db.sessions.filter(x=>x.userId!==target.id);await persist();return reply(res,200,{ok:true});
 }
 if(p==='/api/admin/accounts/update'){
  if(!u||u.role!=='admin')return fail(res,403,'Administrator required');
  const target=db.users.find(x=>x.id===b.id);if(!target)return fail(res,404,'Account not found');
  const next={...target};
  if(Object.hasOwn(b,'username')){const name=typeof b.username==='string'?b.username.trim():'';if(!/^[a-zA-Z0-9_]{3,20}$/.test(name))return fail(res,400,'Invalid username');if(db.users.some(x=>x.id!==target.id&&x.username.toLowerCase()===name.toLowerCase()))return fail(res,409,'Username is taken');next.username=name;}
  if(Object.hasOwn(b,'role')){if(!roles.includes(b.role))return fail(res,400,'Invalid role');next.role=b.role;}
  if(Object.hasOwn(b,'enabled')){if(typeof b.enabled!=='boolean')return fail(res,400,'Invalid status');next.enabled=b.enabled;}
  if(target.role==='admin'&&(!active(next)||next.role!=='admin')&&(target.id===u.id||!db.users.some(x=>x.id!==target.id&&x.role==='admin'&&active(x))))return fail(res,400,'Keep your administrator account active');
  if(Object.hasOwn(b,'password')){if(typeof b.password!=='string'||b.password.length<8||b.password.length>128)return fail(res,400,'Password must be 8–128 characters');next.salt=randomBytes(16).toString('hex');next.hash=scryptSync(b.password,next.salt,64).toString('hex');delete next.passwordHash;}
  Object.assign(target,next);if(!Object.hasOwn(next,'passwordHash'))delete target.passwordHash;if(!active(target)||Object.hasOwn(b,'password')||Object.hasOwn(b,'role'))db.sessions=db.sessions.filter(x=>x.userId!==target.id);await persist();return reply(res,200,{account:accountRecord(target)});
 }
 return fail(res,404,'Not found');
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.mp4':'video/mp4'};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');if(url.pathname.startsWith('/api/'))return await api(req,res,url);
 if(!['GET','HEAD'].includes(req.method))return fail(res,405,'Method not allowed');
 const name=url.pathname==='/'||url.pathname==='/login'?'index.html':decodeURIComponent(url.pathname).slice(1);
 const file=path.resolve(publicDir,name);if(!file.startsWith(publicDir+path.sep)||!mime[path.extname(file)])return fail(res,404,'Not found');
 let st;try{st=await stat(file)}catch{return fail(res,404,'Not found');}if(!st.isFile())return fail(res,404,'Not found');
 const headers={'Content-Type':mime[path.extname(file)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-src 'self' about: https:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",'Cache-Control':name==='index.html'||name.endsWith('.js')||name==='assets/chroma.css'?'no-cache':'public, max-age=3600'};
 let start=0,end=st.size-1,status=200;const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);if(range&&path.extname(file)==='.mp4'){start=Number(range[1]);end=range[2]?Math.min(Number(range[2]),end):end;if(start>end){res.writeHead(416,{'Content-Range':`bytes */${st.size}`});return res.end();}status=206;headers['Content-Range']=`bytes ${start}-${end}/${st.size}`;headers['Accept-Ranges']='bytes';}
 headers['Content-Length']=end-start+1;res.writeHead(status,headers);if(req.method==='HEAD')return res.end();createReadStream(file,{start,end}).pipe(res);
 }catch(e){console.error(e.message);if(!res.headersSent)fail(res,500,'Request failed');else res.end();}});
server.listen(Number(process.env.PORT||3080),process.env.IP||'::',()=>console.log('Chroma ready'));
