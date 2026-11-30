importScripts('./vendor/controller.sw.js');
// The upstream controller owns install/activate and revival.
self.addEventListener('fetch',event=>{
 const controller=self.$scramjetController;
 if(controller.shouldRoute(event))event.respondWith(controller.route(event));
});
