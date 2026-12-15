import {WorkerEntrypoint} from 'cloudflare:workers';
import app from './worker.js';
import {consumeBrowserTicket,consumeHttpTicket,serveBrowserAsset} from './browser-runtime.js';
import {BACKEND_BROWSER_ORIGIN} from '../public/browser-policy.js';

export default app;

// Named service binding only: this handler has no public HTTP route.
// The browser Worker never receives a database binding or account record.
export class BrowserService extends WorkerEntrypoint {
 async consumeTicket(ticket){
  if(this.env.AUTH_ENABLED!=='true')return false;
  return consumeBrowserTicket(this.env.DB,ticket);
 }
 async consumeHttpTicket(ticket,gameAsset=false){
  if(this.env.AUTH_ENABLED!=='true')return false;
  return consumeHttpTicket(this.env.DB,ticket,Date.now(),gameAsset===true);
 }
 async fetch(request){
  const url=new URL(request.url);
  if(url.origin!==BACKEND_BROWSER_ORIGIN)return new Response('Not found',{status:404});
  // Only the path, method and static asset response cross this boundary.
  return serveBrowserAsset(new Request(url.origin+url.pathname,{method:request.method}),this.env);
 }
}
