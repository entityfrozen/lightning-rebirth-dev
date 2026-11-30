// Scramjet 1.x creates its IndexedDB stores in controller.init(). Its
// service worker reads the cookie store as soon as it is constructed,
// so registering the worker first can create an empty version-1 database.
export async function initializeEngine({initialize,register,activate}){
 await initialize();
 const registration=await register();
 await activate(registration);
 return registration;
}
