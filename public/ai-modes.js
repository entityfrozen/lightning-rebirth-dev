// NVIDIA NIM: reasoning_effort is supported by Nemotron 3.5 Super.
// Only known modes can change the model's token budget or reasoning level.
export const AI_MODEL='nvidia/nemotron-3.5-super-vl-120b-a12b';
export const AI_MODES=Object.freeze({
 instant:Object.freeze({label:'Instant',reasoning_effort:'none',max_tokens:2048,timeout:45000}),
 smart:Object.freeze({label:'Smart',reasoning_effort:'low',max_tokens:8192,timeout:90000}),
 ultra:Object.freeze({label:'Ultra Smart',reasoning_effort:'high',max_tokens:16384,timeout:180000})
});
export function resolveMode(value){return Object.hasOwn(AI_MODES,value)?value:'instant';}
export function aiOptions(value){
 const {reasoning_effort,max_tokens,timeout}=AI_MODES[resolveMode(value)];
 return {body:{model:AI_MODEL,reasoning_effort,max_tokens,temperature:0.6,stream:false},timeout};
}
