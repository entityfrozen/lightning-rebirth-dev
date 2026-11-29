
export const engines=Object.freeze([
 Object.freeze({id:'scramjet',name:'Scramjet',version:'2.1.0',status:'Runtime unavailable',description:'Preferred engine. Uses Direct until the isolated runtime is available.'}),
 Object.freeze({id:'vanillia',name:'VanilliaPXY',version:'0.4.0',status:'Test mode',description:'Uses the private backend for Example Domain. Other sites use Direct.'}),
 Object.freeze({id:'direct',name:'Direct',version:'',status:'Available',description:'Loads sites that allow embedding, with external navigation for the rest.'})
]);
export function normalizeEngine(value){return engines.some(engine=>engine.id===value)?value:'scramjet';}
export function preferenceKey(accountId){return 'chroma.browser.engine.'+String(accountId);}
export function readEngine(storage,accountId){try{return normalizeEngine(storage.getItem(preferenceKey(accountId)));}catch{return 'scramjet';}}
export function writeEngine(storage,accountId,value){const engine=normalizeEngine(value);try{storage.setItem(preferenceKey(accountId),engine);return true;}catch{return false;}}
export function engineRoute(preference,view){
 const preferred=normalizeEngine(preference);
 const actual=preferred==='vanillia'&&view.mode==='preview'?'vanillia':'direct';
 return {preferred,actual,fallback:preferred!==actual};
}
