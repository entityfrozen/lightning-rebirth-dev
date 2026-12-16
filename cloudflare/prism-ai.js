import {aiOptions,resolveMode} from '../public/ai-modes.js';
import {normalizePrismPreferences,preparePrismTurn,prismContext,prismSystem,prismModelOptions,prismLines,normalizeHumanizerOptions,humanizerRequest,humanizerPlanRequest,sameRevision} from '../public/prism-workspace.js';

const ANSWER_LIMIT=30000;
const safeError=(status,message)=>Object.assign(Error(message),{status});
async function readAnswer(response,onDelta){
 let answer='',truncated=false,finished=false;
 function add(value){
  if(typeof value!=='string'||!value)return;
  const room=ANSWER_LIMIT-answer.length,part=value.slice(0,room);
  if(part){answer+=part;onDelta(part);}
  if(value.length>room)truncated=true;
 }
 if(!response.headers.get('content-type')?.includes('text/event-stream')){
  const data=await response.json(),choice=data.choices?.[0];
  add(choice?.message?.content);truncated||=choice?.finish_reason==='length';finished=true;
 }else{
  for await(const line of prismLines(response.body)){
   if(!line.startsWith('data:'))continue;
   const value=line.slice(5).trim();
   if(value==='[DONE]'){finished=true;break;}
   if(!value)continue;
   const data=JSON.parse(value);
   if(data.error)throw safeError(502,'AI provider interrupted the response.');
   const choice=data.choices?.[0];
   // Reasoning text is not the final answer. Never expose or store it.
   add(choice?.delta?.content);
   if(choice?.finish_reason){finished=true;truncated||=choice.finish_reason==='length';}
   if(truncated&&answer.length>=ANSWER_LIMIT){finished=true;break;}
  }
 }
 if(!finished)throw safeError(502,'The AI connection ended before the answer was complete. Try again.');
 if(!answer.trim())throw safeError(502,'No final answer was returned. Try a lower reasoning mode or a shorter request.');
 return {answer,truncated};
}
export async function handlePrism(req,input,{db,u,keys,reply,fail,limited,ensureState,readChat,writeSlot,chatList,send=fetch}){
 if(!keys.NVIDIA_API_KEY)return fail(503,'AI is not configured.');
 if(await limited(db,req,'ai:'+u.id,30))return fail(429,'AI limit reached.');
 await ensureState(db);
 const chat=input.chat===undefined?'ai':input.chat;
 const thread=await readChat(db,u.id,chat);if(!thread)return fail(404,'Chat not found');
 if((Object.hasOwn(input,'revision')||input.action==='edit'||input.action==='regenerate')&&input.revision!==thread.revision)return fail(409,'Conversation changed on another device. Reopen Prism and try again.');
 let turn;try{turn=preparePrismTurn(thread.value,input);}catch(e){return fail(400,e.message);}
 const settings=normalizePrismPreferences(input.settings),mode=resolveMode(input.mode),options=aiOptions(mode),stream=input.stream===true;
 const providerOptions=prismModelOptions(options.body,settings);
 const abort=new AbortController();
 const humanize=turn.user.task==='humanize';
 let humanizer;try{humanizer=humanize?normalizeHumanizerOptions(input.humanizer):null;}catch(e){return fail(400,e.message);}
 const polish=humanize&&input.refine===true;
 const signal=AbortSignal.any([AbortSignal.timeout(options.timeout+15000+(polish?45000:0)),req.signal,abort.signal]);
 let messages=humanize?humanizerRequest(turn.user.content,settings,humanizer):[{role:'system',content:prismSystem(turn.user.task,settings)},...prismContext(turn.user.task==='chat'?turn.base:[],turn.user)];
 const refs=[];
 let response;
 try{
  if(polish){
   // Structural revision plans the organization first; lighter modes
   // produce a candidate and review its fidelity in the second pass.
   const planning=humanizer.depth==='deep';
   const draftResponse=await send('https://integrate.api.nvidia.com/v1/chat/completions',{
    method:'POST',headers:{Authorization:'Bearer '+keys.NVIDIA_API_KEY,'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify({...providerOptions,...prismModelOptions(aiOptions('instant').body,settings),max_tokens:4096,stream:false,messages:planning?humanizerPlanRequest(turn.user.content,settings,humanizer):messages}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])
   });
   if(!draftResponse.ok){await draftResponse.body?.cancel();return fail(502,'The first polish pass failed. Try again or turn off Two-pass polish.');}
   const draft=await readAnswer(draftResponse,()=>{});
   if(draft.truncated)return fail(502,'The first polish pass reached its limit. Shorten the text or turn off Two-pass polish.');
   messages=planning?humanizerRequest(turn.user.content,settings,humanizer,undefined,draft.answer):humanizerRequest(turn.user.content,settings,humanizer,draft.answer);
  }
  response=await send('https://integrate.api.nvidia.com/v1/chat/completions',{
   method:'POST',headers:{Authorization:'Bearer '+keys.NVIDIA_API_KEY,'Content-Type':'application/json',Accept:stream?'text/event-stream':'application/json'},
   body:JSON.stringify({...providerOptions,stream,messages}),signal
  });
 }catch{return fail(503,'AI connection timed out or is unavailable.');}
 if(response.status!==200){
  try{await response.body?.cancel();}catch{}
  return fail(502,settings.aiModel==='ultra'&&[400,403,404,422].includes(response.status)?'Ultra is not available with the configured provider. Switch to Super.':'AI provider is temporarily unavailable.');
 }
 async function complete(onDelta){
  // Validate the completed writing revision before displaying it as a result.
  // Chat retains normal token streaming.
  const result=await readAnswer(response,humanize?()=>{}:onDelta);
  if(signal.aborted)throw safeError(503,'Request stopped before the answer was saved.');
  if(humanize&&result.truncated)throw safeError(422,'The revision was incomplete. Your original is unchanged. Shorten the text or select a larger reasoning budget.');
  if(humanize&&sameRevision(turn.user.content,result.answer))throw safeError(422,'Prism returned the original text without changes. No revision was saved.');
  const saved=[...turn.base,turn.user,{role:'assistant',content:result.answer,mode,model:providerOptions.model,task:turn.user.task,sources:refs}].slice(-50);
  while(saved.length>2&&new TextEncoder().encode(JSON.stringify(saved)).byteLength>900000)saved.splice(0,2);
  if(!await writeSlot(db,u.id,chat,saved,thread.revision))throw safeError(409,'Conversation changed on another device. Reopen Prism and try again.');
  if(humanize)onDelta(result.answer);
  return {...result,mode,model:providerOptions.model,sources:refs,messages:saved,chat,chats:await chatList(db,u.id),revision:thread.revision===null?0:thread.revision+1};
 }
 if(!stream){
  try{return reply(200,await complete(()=>{}));}
  catch(e){return fail(e.status||503,e.status?e.message:'The request could not be completed.');}
 }
 // Stream final-answer tokens only, then atomically persist the completed turn.
 const encoder=new TextEncoder();let cancelled=false;
 const output=new ReadableStream({
  start(controller){
   const emit=event=>{if(!cancelled)controller.enqueue(encoder.encode(JSON.stringify(event)+'\n'));};
   void (async()=>{
    try{
     const result=await complete(text=>emit({type:'delta',text}));
     emit({type:'done',result});
    }catch(e){if(!cancelled)emit({type:'error',status:e.status||503,error:e.status?e.message:'The request could not be completed.'});}
    finally{if(!cancelled)controller.close();}
   })();
  },
  cancel(){cancelled=true;abort.abort();}
 });
 return new Response(output,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform','X-Content-Type-Options':'nosniff'}});
}
