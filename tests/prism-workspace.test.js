import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePrismPreferences,normalizeHumanizerOptions,humanizerRequest,humanizerPlanRequest,sameRevision,preparePrismTurn,prismContext,prismSystem,prismModelOptions,prismLines} from '../public/prism-workspace.js';
import {normalizePreferences} from '../public/preferences.js';
import {handlePrism} from '../cloudflare/prism-ai.js';
test('Prism customization is validated and synchronized through preferences',()=>{
 const p=normalizePreferences({aiTone:'casual',aiModel:'ultra',aiLength:'brief',aiPersona:'editor',aiInstructions:' Keep it clear. '});
 assert.equal(p.aiInstructions,'Keep it clear.');
 assert.equal(p.aiModel,'ultra');assert.equal(p.aiTone,'casual');
 assert.equal(normalizePrismPreferences({aiModel:'__proto__',aiTone:'bad'}).aiModel,'super');
 assert.equal(prismModelOptions({reasoning_effort:'low'},p).reasoning_effort,'medium');
 assert.match(prismSystem('humanize',p,false),/Preserve facts/);
});
test('retired tools reject new requests and preserve previous attachment data without sending it to the model',()=>{
 const old=[{role:'user',content:'Old prompt',task:'document',attachment:{name:'notes.txt',text:'private attachment'}},{role:'assistant',content:'Old answer'}];
 for(const task of ['document','research'])assert.throws(()=>preparePrismTurn([],{content:'Question',task}));
 assert.throws(()=>preparePrismTurn([],{content:'Question',attachment:{name:'notes.txt',text:'file'}}));
 assert.throws(()=>preparePrismTurn(old,{action:'regenerate'}));
 const turn=preparePrismTurn(old,{content:'New question'});
 assert.deepEqual(turn.base,old);assert.doesNotMatch(JSON.stringify(prismContext(turn.base,turn.user)),/private attachment/);
});
test('edit and regeneration replace only the latest completed turn',()=>{
 const old=[{role:'user',content:'first'},{role:'assistant',content:'one'},{role:'user',content:'second',task:'humanize'},{role:'assistant',content:'two'}];
 const retry=preparePrismTurn(old,{action:'regenerate'});
 assert.equal(retry.user.content,'second');assert.equal(retry.user.task,'humanize');assert.deepEqual(retry.base,old.slice(0,2));
 assert.equal(preparePrismTurn(old,{action:'edit',content:'updated'}).user.content,'updated');
 assert.throws(()=>preparePrismTurn([],{action:'regenerate'}));
});
function fixture(provider,history=[],revision=null){
 let saved=null,sent=null,searches=0;
 const deps={db:{},u:{id:'a'},keys:{NVIDIA_API_KEY:'mock'},reply:(status,value)=>Response.json(value,{status}),fail:(status,error)=>Response.json({error},{status}),limited:async()=>false,ensureState:async()=>{},readChat:async()=>({value:history,revision}),writeSlot:async(_db,_u,_chat,value,rev)=>{assert.equal(rev,revision);saved=value;return true;},chatList:async()=>[],research:async()=>{searches++;return [{title:'Reference',url:'https://example.com/',content:'Evidence'}];},send:async(_url,init)=>{sent=JSON.parse(init.body);return provider();}};
 return {deps,get saved(){return saved;},get sent(){return sent;},get searches(){return searches;}};
}
const req=()=>new Request('https://chroma.test/api/ai',{method:'POST'});
test('streaming sends final tokens only and saves the completed turn once',async()=>{
 const provider=()=>new Response('data: {"choices":[{"delta":{"reasoning_content":"private"}}]}\n\ndata: {"choices":[{"delta":{"content":"Hello "}}]}\n\ndata: {"choices":[{"delta":{"content":"world"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n',{headers:{'content-type':'text/event-stream'}});
 const f=fixture(provider);
 const response=await handlePrism(req(),{content:'Question',task:'humanize',stream:true,revision:null},f.deps);
 const events=[];for await(const line of prismLines(response.body))events.push(JSON.parse(line));
 assert.equal(events.filter(e=>e.type==='delta').map(e=>e.text).join(''),'Hello world');
 assert.equal(events.at(-1).type,'done');assert.equal(f.saved[1].content,'Hello world');
 assert.equal(f.searches,0);assert.match(f.sent.messages[0].content,/Preserve facts/);
 assert.doesNotMatch(JSON.stringify(events),/private/);
});
test('interrupted streaming does not save a partial response',async()=>{
 const f=fixture(()=>new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n',{headers:{'content-type':'text/event-stream'}}));
 const response=await handlePrism(req(),{content:'Question',stream:true,revision:null},f.deps);
 const events=[];for await(const line of prismLines(response.body))events.push(JSON.parse(line));
 assert.equal(events.at(-1).type,'error');assert.equal(f.saved,null);
});
test('legacy chat works without calling search, and new retired-tool requests fail',async()=>{
 const f=fixture(()=>Response.json({choices:[{message:{content:'Summary'},finish_reason:'stop'}]}));
 const response=await handlePrism(req(),{content:'Summarize',search:true,task:'summarize',revision:null},f.deps);
 assert.equal(response.status,200);assert.equal(f.searches,0);assert.deepEqual(f.saved[1].sources,[]);
 for(const input of [{task:'research'},{task:'document'},{attachment:{name:'notes.txt',text:'private document'}}]){
  const g=fixture(()=>{throw Error('Provider should not be called');});
  const rejected=await handlePrism(req(),{content:'Question',revision:null,...input},g.deps);
  assert.equal(rejected.status,400);assert.equal(g.sent,null);assert.equal(g.saved,null);assert.equal(g.searches,0);
 }
});

test('two-pass humanizing reviews a candidate against the original and saves only the final text',async()=>{
 const f=fixture(()=>Response.json({choices:[{message:{content:'Final revision'},finish_reason:'stop'}]}));
 const calls=[];f.deps.send=async(_url,init)=>{calls.push(JSON.parse(init.body));return Response.json({choices:[{message:{content:calls.length===1?'First draft':'Final revision'},finish_reason:'stop'}]});};
 const response=await handlePrism(req(),{content:'Original draft',task:'humanize',refine:true,revision:null},f.deps);
 assert.equal(response.status,200);assert.equal(calls.length,2);assert.equal(calls[0].stream,false);
 assert.match(calls[1].messages.at(-1).content,/Original draft/);assert.match(calls[1].messages.at(-1).content,/First draft/);
 assert.equal(f.saved[1].content,'Final revision');assert.equal(f.saved.length,2);
});
test('ordinary writing does not send unrelated conversation history to the provider',async()=>{
 const f=fixture(()=>Response.json({choices:[{message:{content:'Revision'},finish_reason:'stop'}]}),[{role:'user',content:'Unrelated old text'},{role:'assistant',content:'Old answer'}]);
 const response=await handlePrism(req(),{content:'New draft',task:'rewrite',revision:null},f.deps);
 assert.equal(response.status,200);assert.doesNotMatch(JSON.stringify(f.sent.messages),/Unrelated old text/);
});

test('humanizer depth and writing samples are bounded and isolated from saved conversation history',async()=>{
 const original='Our study included 25 people.';
 const options={depth:'deep',sample:'A short example of my own writing.'};
 assert.equal(normalizeHumanizerOptions({depth:'invalid'}).depth,'balanced');
 assert.throws(()=>normalizeHumanizerOptions({sample:'x'.repeat(2001)}));
 const messages=humanizerRequest(original,{},options);
 assert.match(messages[0].content,/Reorganize paragraphs/);
 assert.match(messages[0].content,/Never import its facts/);
 assert.deepEqual(JSON.parse(messages[1].content),{original,styleSample:options.sample});
 const f=fixture(()=>Response.json({choices:[{message:{content:'The study included 25 people.'},finish_reason:'stop'}]}));
 const response=await handlePrism(req(),{content:original,task:'humanize',humanizer:options,revision:null},f.deps);
 assert.equal(response.status,200);
 assert.match(f.sent.messages[1].content,/A short example/);
 assert.doesNotMatch(JSON.stringify(f.saved),/A short example/);
});
test('second pass reviews the source instead of asking for another generic rewrite',()=>{
 const messages=humanizerRequest('Original text',{}, {depth:'light'},'Candidate text');
 assert.match(messages[0].content,/fidelity review, not a new rewrite/);
 assert.deepEqual(JSON.parse(messages[1].content),{original:'Original text',candidate:'Candidate text'});
});

test('unchanged humanizer results are not saved or streamed as successful revisions',async()=>{
 const original='A ball can be thrown, kicked, or rolled.';
 assert.equal(sameRevision(original,' A ball can be thrown,\n kicked, or rolled. '),true);
 assert.equal(sameRevision(original,'A ball can roll.'),false);
 const f=fixture(()=>Response.json({choices:[{message:{content:original},finish_reason:'stop'}]}));
 const response=await handlePrism(req(),{content:original,task:'humanize',refine:true,stream:true,revision:null},f.deps);
 const events=[];for await(const line of prismLines(response.body))events.push(JSON.parse(line));
 assert.equal(events.length,1);assert.equal(events[0].type,'error');assert.equal(events[0].status,422);
 assert.match(events[0].error,/without changes/);assert.equal(f.saved,null);
});
test('a truncated revision is not displayed or persisted',async()=>{
 const f=fixture(()=>Response.json({choices:[{message:{content:'Incomplete'},finish_reason:'length'}]}));
 const response=await handlePrism(req(),{content:'Original text',task:'humanize',revision:null},f.deps);
 assert.equal(response.status,422);assert.equal(f.saved,null);
});

test('structural mode plans the revision before composing the full text',async()=>{
 const f=fixture(()=>Response.json({choices:[{message:{content:'Revised text'},finish_reason:'stop'}]}));
 const calls=[];f.deps.send=async(_url,init)=>{calls.push(JSON.parse(init.body));return Response.json({choices:[{message:{content:calls.length===1?'Lead with the main idea.':'A clearer revised draft.'},finish_reason:'stop'}]});};
 const response=await handlePrism(req(),{content:'Original draft',task:'humanize',humanizer:{depth:'deep'},refine:true,revision:null},f.deps);
 assert.equal(response.status,200);assert.equal(calls.length,2);
 assert.match(calls[0].messages[0].content,/Do not rewrite the draft yet/);
 assert.deepEqual(JSON.parse(calls[1].messages[1].content),{original:'Original draft',editorialPlan:'Lead with the main idea.'});
 assert.equal(f.saved[1].content,'A clearer revised draft.');
 assert.doesNotMatch(JSON.stringify(f.saved),/Lead with the main idea/);
});
