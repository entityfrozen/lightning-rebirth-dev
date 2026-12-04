// Worker revision: inline data resources are permitted by the worker-only policy.
// Reference service worker routing from MercuryWorkshop/Scramjet v2.1.0.
importScripts('/assets/scramjet2/controller.sw.js');
self.addEventListener('fetch',event=>{
 if(self.$scramjetController.shouldRoute(event))event.respondWith(self.$scramjetController.route(event));
});
