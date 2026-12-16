import {AI_MODES,resolveMode} from './ai-modes.js';
import {PRISM_TOOLS,PRISM_TONES,PRISM_LENGTHS,PRISM_PERSONAS,PRISM_MODELS,normalizePrismPreferences,resolvePrismTool,MAX_MESSAGE_CHARS,HUMANIZE_DEPTHS,MAX_STYLE_SAMPLE_CHARS,sameRevision} from './prism-workspace.js';
import {requestPrism} from './prism-client.js';
import {renderMarkdown,copyButton,safeLink} from './prism-markdown.js';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const glyphs={send:'m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13',plus:'M12 5v14M5 12h14',globe:'M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',up:'M12 19V5m-6 6 6-6 6 6',down:'M12 5v14m-6-6 6 6 6-6',bolt:'m13 2-9 12h7l-1 8 10-12h-7z',brain:'M12 5a4 4 0 0 0-7 3 4 4 0 0 0-1 7 4 4 0 0 0 8 2V5Zm0 0a4 4 0 0 1 7 3 4 4 0 0 1 1 7 4 4 0 0 1-8 2M5 8l3 2m11-2-3 2M8 15l-2 1m10-1 2 1',spark:'m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z',code:'m9 6-6 6 6 6m6-12 6 6-6 6',pen:'m4 20 4-1 12-12-4-4L4 15zM13 6l4 4',book:'M12 6c-3-3-7-3-10-2v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Zm0 0v15'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',glyphs[name]);svg.append(path);return svg;}
function button(label,kind='prism-button',glyph){const b=el('button',null,kind);b.type='button';if(glyph)b.append(icon(glyph));if(label)b.append(el('span',label));return b;}
function mark(){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d','M24 4 44 37 24 44 4 37 24 4ZM24 4v40M4 37l20-13 20 13');p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.5');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;}
const inflight=new Map();
const writing=['rewrite','proofread','expand','shorten','summarize'];
function selectField(label,options,value,cls='prism-select'){
 const select=el('select',null,cls);select.setAttribute('aria-label',label);
 for(const [id,option] of Object.entries(options)){const node=el('option',typeof option==='string'?option:option.label);node.value=id;select.append(node);}
 select.value=value;return select;
}
function field(label,control){const wrap=el('label',null,'prism-field');wrap.append(el('span',label),control);return wrap;}
function downloadText(text){
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=el('a');
 a.href=url;a.download='prism-response.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function sourceList(sources){
 const entries=(Array.isArray(sources)?sources:[]).map((s,i)=>({...s,url:safeLink(s.url),number:i+1})).filter(s=>s.url);
 if(!entries.length)return null;
 const details=el('details',null,'prism-sources');details.open=true;
 details.append(el('summary',entries.length+' web source'+(entries.length===1?'':'s')));
 const list=el('div',null,'prism-source-list');
 for(const source of entries){
  const a=el('a',null,'prism-source'),copy=el('span',null,'prism-source-copy');
  a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';
  copy.append(el('strong',source.title||source.url),el('small',new URL(source.url).hostname));
  a.append(el('span',String(source.number),'prism-source-index'),copy);list.append(a);
 }
 details.append(list);return details;
}

export function mountAI(stage,api,user,preferences={},account={}){
 let chat='ai',chats=[],history=[],revision=null,busy=false,loaded=false,available=false;
 let selectedMode=resolveMode(preferences.aiMode),settings=normalizePrismPreferences(preferences),task='chat';
 let editorFailure='',editing=false,previousDraft=null,pendingUser=null,pendingAction='send',pendingText='',pendingLabel='',streamNode=null,abortActive=null;
 const section=el('section',null,'prism-shell prism-studio prism-next'),head=el('header',null,'prism-header'),identity=el('div',null,'prism-identity'),logo=el('span',null,'prism-mark');
 logo.append(mark());logo.setAttribute('aria-hidden','true');
 const name=el('div',null,'prism-studio-name');name.append(el('strong','Prism'));
 const historyToggle=button('Chats','prism-button prism-history-toggle'),title=el('span','New chat','prism-current-title');
 identity.append(historyToggle,logo,name,title);
 const headerActions=el('div',null,'prism-header-actions'),custom=el('details',null,'prism-custom'),customToggle=el('summary','Customize'),settingsPanel=el('div',null,'prism-settings-panel');
 const model=selectField('Model',PRISM_MODELS,settings.aiModel),tone=selectField('Tone',PRISM_TONES,settings.aiTone),length=selectField('Response length',PRISM_LENGTHS,settings.aiLength),persona=selectField('Personality',PRISM_PERSONAS,settings.aiPersona);
 const instructions=el('textarea',null,'prism-instructions');instructions.maxLength=1200;instructions.rows=4;instructions.value=settings.aiInstructions;instructions.placeholder='e.g. Prefer clear examples and plain English.';
 const settingGrid=el('div',null,'prism-setting-grid');settingGrid.append(field('Model',model),field('Tone',tone),field('Length',length),field('Personality',persona));
 const saveSettings=button('Save preferences'),settingsStatus=el('small',null,'prism-setting-status');settingsStatus.setAttribute('role','status');
 settingsPanel.append(el('h3','Make Prism yours'),el('p','These preferences sync to your account. Ultra depends on provider access.'),settingGrid,field('Custom instructions',instructions),saveSettings,settingsStatus);
 custom.append(customToggle,settingsPanel);
 const reset=button('New chat','prism-button prism-new','plus');headerActions.append(custom,reset);head.append(identity,headerActions);
 saveSettings.onclick=async()=>{
  settings=normalizePrismPreferences({aiModel:model.value,aiTone:tone.value,aiLength:length.value,aiPersona:persona.value,aiInstructions:instructions.value});
  saveSettings.disabled=true;settingsStatus.textContent='Saving…';
  try{const ok=await account.updatePreferences?.(settings);settingsStatus.textContent=ok===false?'Sync pending. Preferences are active here.':'Preferences saved.';}
  catch{settingsStatus.textContent='Sync failed. Preferences are active here.';}
  finally{saveSettings.disabled=false;updateControls();}
 };
 custom.addEventListener('keydown',event=>{if(event.key==='Escape'){custom.open=false;customToggle.focus();}});

 const layout=el('div',null,'prism-layout'),sidebar=el('aside',null,'prism-sidebar'),sideHead=el('div',null,'prism-sidebar-head'),chatSearch=el('input',null,'prism-chat-search'),chatList=el('div',null,'prism-chat-list'),removeChat=button('Delete conversation','prism-button prism-delete');
 sidebar.setAttribute('aria-label','Conversation history');chatSearch.type='search';chatSearch.placeholder='Find a chat';chatSearch.setAttribute('aria-label','Find a chat');
 sideHead.append(el('strong','Conversations'),el('small','Saved to your account'));sidebar.append(sideHead,chatSearch,chatList,removeChat);
 let collapsed=true;
 function showSidebar(){sidebar.hidden=collapsed;historyToggle.setAttribute('aria-expanded',String(!collapsed));}
 historyToggle.onclick=()=>{collapsed=!collapsed;showSidebar();};showSidebar();

 const workspace=el('div',null,'prism-workspace'),toolBar=el('div',null,'prism-tool-rail'),toolButtons=new Map();
 const toolGroups=[['chat','Chat','spark'],['humanize','Humanizer','pen'],['writing','Writing Studio','pen']];
 const writingSelect=selectField('Writing action',Object.fromEntries(writing.map(key=>[key,PRISM_TOOLS[key]])),'rewrite','prism-select prism-writing-action');
 for(const [key,label,glyph] of toolGroups){
  const b=button(label,'prism-tool-tab',glyph);b.onclick=()=>setTask(key==='writing'?writingSelect.value:key);toolButtons.set(key,b);toolBar.append(b);
 }
 writingSelect.onchange=()=>setTask(writingSelect.value);toolBar.append(writingSelect);
 const log=el('div',null,'prism-scroll'),thread=el('div',null,'prism-thread');log.append(thread);log.setAttribute('aria-label','Prism conversation');log.tabIndex=0;
 const dock=el('div',null,'prism-dock'),notice=el('div','Loading your conversation…','prism-notice'),form=el('form',null,'prism-composer'),input=el('textarea');
 notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 input.maxLength=MAX_MESSAGE_CHARS;input.rows=1;
 const editBar=el('div',null,'prism-edit-bar'),cancelEdit=button('Cancel edit');editBar.append(el('span','Editing latest message'),cancelEdit);editBar.hidden=true;
 const toolbar=el('div',null,'prism-toolbar'),left=el('div',null,'prism-tools'),right=el('div',null,'prism-send-tools');
 const mode=selectField('Reasoning mode',AI_MODES,selectedMode,'prism-select prism-reason-select');
 const counter=el('small',null,'prism-counter'),send=button('','prism-send','send'),stop=button('Stop','prism-button prism-stop');send.type='submit';send.setAttribute('aria-label','Send message');stop.hidden=true;
 const footer=el('p','Prism can make mistakes. Check important information.','prism-disclaimer'),jump=button('Latest','prism-button prism-jump','down');jump.hidden=true;
 left.append(mode);right.append(counter,stop,send);toolbar.append(left,right);form.append(editBar,input,toolbar);dock.append(jump,notice,form,footer);workspace.append(toolBar,log,dock);layout.append(sidebar,workspace);section.append(head,layout);stage.append(section);
 const editor=el('section',null,'prism-editor'),editorHeader=el('header',null,'prism-editor-header'),editorTitle=el('h1'),editorHint=el('p'),editorHeading=el('div');
 editorHeading.append(editorTitle,editorHint);
 const refineLabel=el('label',null,'prism-refine-option'),refine=el('input');refine.type='checkbox';refine.checked=true;
 refineLabel.append(refine,el('span','Two-pass polish'));refineLabel.title='Structural mode plans the revision, then writes it. Other modes revise first, then review for accuracy.';
 const humanizerControls=el('div',null,'prism-humanizer-controls');
 const depth=selectField('Rewrite depth',HUMANIZE_DEPTHS,'deep');
 humanizerControls.append(field('Rewrite depth',depth),refineLabel);
 const sampleDetails=el('details',null,'prism-style-sample'),sampleSummary=el('summary','Match my writing style (optional)'),sampleHint=el('p','Paste a short example of your own writing. It is sent to the AI provider for this rewrite, but not saved to your Chroma chat history.');
 const sample=el('textarea',null,'prism-style-input');sample.maxLength=MAX_STYLE_SAMPLE_CHARS;sample.rows=3;sample.placeholder='A paragraph you wrote yourself…';sample.setAttribute('aria-label','Optional writing sample');
 sampleDetails.append(sampleSummary,sampleHint,sample);editorHeader.append(editorHeading,humanizerControls);
 const editorGrid=el('div',null,'prism-editor-grid'),original=el('div',null,'prism-editor-pane'),resultPane=el('div',null,'prism-editor-pane prism-output-pane');
 const originalHead=el('div',null,'prism-pane-head'),originalCount=el('small'),clearText=button('Clear','prism-copy');
 originalHead.append(el('strong','Original text'),originalCount,clearText);original.append(originalHead);
 const resultHead=el('div',null,'prism-pane-head'),resultTitle=el('strong','Revised text'),resultCount=el('small'),resultBody=el('div',null,'prism-editor-result'),resultActions=el('div',null,'prism-editor-actions');
 resultBody.tabIndex=0;resultBody.setAttribute('aria-label','Revised text');resultHead.append(resultTitle,resultCount);resultPane.append(resultHead,resultBody,resultActions);
 editorGrid.append(original,resultPane);editor.append(editorHeader,sampleDetails,editorGrid);workspace.insertBefore(editor,dock);editor.hidden=true;
 const words=text=>text.trim()?text.trim().split(/\s+/u).length:0;
 const lastWriting=()=>{for(let i=history.length-1;i>0;i--){const answer=history[i],question=history[i-1];if(answer.role==='assistant'&&question.role==='user'&&question.task===task)return {answer,question,index:i};}return null;};
 function editorCounts(){originalCount.textContent=words(input.value)+' words';resultCount.textContent=words(busy&&pendingUser?pendingText:editorFailure?'':lastWriting()?.answer.content||'')+' words';}
 function updateEditor(){
  const active=task!=='chat';section.classList.toggle('prism-writing-view',active);editor.hidden=!active;log.hidden=active;
  if(active){if(form.parentNode!==original)original.append(form);editorTitle.textContent=task==='humanize'?'Make it sound like you.':PRISM_TOOLS[task].label;editorHint.textContent=task==='humanize'?'Structural rewrite revises organization and phrasing; Light edit preserves the original structure.':PRISM_TOOLS[task].hint;humanizerControls.hidden=task!=='humanize';sampleDetails.hidden=task!=='humanize';jump.hidden=true;input.rows=12;}
  else{if(form.parentNode!==dock)dock.insertBefore(form,footer);input.rows=1;}
  send.setAttribute('aria-label',active?PRISM_TOOLS[task].label:'Send message');
  editorCounts();
 }
 clearText.onclick=()=>{if(busy)return;editorFailure='';input.value='';account.saveDraft?.(chat,'');updateControls();drawEditor();input.focus();};
 function drawEditor(){
  const saved=editorFailure?null:lastWriting(),unchanged=saved&&task==='humanize'&&sameRevision(saved.question.content,saved.answer.content);
  const text=busy&&pendingUser?pendingText:unchanged?'':saved?.answer.content||'';
  resultTitle.textContent=busy?'Revised text':editorFailure||unchanged?'No revision':saved&&!sameRevision(input.value,saved.question.content)?'Previous result':'Revised text';
  resultBody.textContent=text||(busy?'Working on your text…':editorFailure|| (unchanged?'The earlier result was identical to its original.':'Your revised text will appear here.'));resultBody.classList.toggle('is-placeholder',!text);resultActions.replaceChildren();
  if(busy&&pendingUser){streamNode=resultBody;editorCounts();return;}
  if(saved&&!unchanged){
   const restore=button('Restore original','prism-copy');restore.onclick=()=>{input.value=saved.question.content;account.saveDraft?.(chat,input.value);updateControls();drawEditor();input.focus();};
   const reuse=button('Use as input','prism-copy');reuse.disabled=saved.answer.content.length>MAX_MESSAGE_CHARS;reuse.onclick=()=>{input.value=saved.answer.content;account.saveDraft?.(chat,input.value);updateControls();drawEditor();input.focus();};
   const download=button('Download','prism-copy');download.onclick=()=>downloadText(saved.answer.content);
   resultActions.append(copyButton(saved.answer.content,'Copy'),download,restore,reuse);
  }
  editorCounts();
 }
 const scrollBottom=()=>{log.scrollTop=log.scrollHeight;};
 function resizeInput(){if(task!=='chat'){input.style.height='';return;}input.style.height='auto';input.style.height=Math.min(input.scrollHeight,180)+'px';}
 function setTask(value){
  editorFailure='';task=resolvePrismTool(value);
  if(writing.includes(task))writingSelect.value=task;
  writingSelect.hidden=!writing.includes(task);
  for(const [key,b] of toolButtons)b.setAttribute('aria-pressed',String(key===(writing.includes(task)?'writing':task)));
  input.placeholder=PRISM_TOOLS[task].hint;input.setAttribute('aria-label',input.placeholder);
  if(available&&!busy)notice.textContent='';
  updateControls();
  if(loaded&&!busy)draw();
 }
 function updateControls(){
  send.disabled=busy||!loaded||!available||!input.value.trim();
  send.hidden=!!abortActive;stop.hidden=!abortActive;stop.disabled=!abortActive;
  reset.disabled=busy||!loaded;removeChat.disabled=busy||!loaded||(!history.length&&chat==='ai');
  mode.disabled=busy;
  for(const b of toolButtons.values())b.disabled=busy;
  writingSelect.disabled=busy;input.disabled=busy;editBar.hidden=!editing;cancelEdit.disabled=busy;
  counter.textContent=input.value.length.toLocaleString()+' / '+MAX_MESSAGE_CHARS.toLocaleString();
  for(const b of chatList.querySelectorAll('button'))b.disabled=busy||b.dataset.chat===chat;
  refine.disabled=busy;depth.disabled=busy;sample.disabled=busy;clearText.disabled=busy||!input.value;
  updateEditor();resizeInput();
 }
 mode.onchange=()=>{selectedMode=resolveMode(mode.value);account.updatePreferences?.({aiMode:selectedMode});};
 stop.onclick=()=>{if(abortActive){pendingLabel='Stopping…';stop.disabled=true;abortActive.abort();}};
 function renderWelcome(){
  const hero=el('div',null,'prism-welcome prism-studio-welcome'),image=el('img',null,'prism-welcome-logo');image.src='/assets/prism-blossom.svg';image.alt='';image.width=86;image.height=86;
  hero.append(image,el('span','YOUR SPACE TO THINK','prism-kicker'),el('h1',task==='chat'?'What are we working on?':PRISM_TOOLS[task].label),el('p',task==='chat'?'Ask questions, refine your writing or develop an idea.':PRISM_TOOLS[task].hint));
  const suggestions=el('div',null,'prism-studio-suggestions');
  for(const [key,label,hint] of [['humanize','Refine my writing','Natural voice, clearer sentences'],['rewrite','Writing Studio','Rewrite, polish and develop ideas'],['proofread','Polish a draft','Grammar, spelling and clarity'],['summarize','Summarize text','Keep the important details']]){
   const b=button('','prism-suggestion','pen');
   const text=el('span');text.append(el('strong',label),el('small',hint));b.append(text);b.onclick=()=>{setTask(key);input.focus();};suggestions.append(b);
  }
  if(task==='chat')hero.append(suggestions);thread.append(hero);
 }
 function canRevise(){const last=history.at(-2);return last?.role==='user'&&history.at(-1)?.role==='assistant'&&!last.attachment&&!['document','research'].includes(last.task);}
 function renderUser(item,index,allowEdit){
  const message=el('article',null,'prism-message user'),bubble=el('div',null,'prism-user-bubble');
  if(item.task&&item.task!=='chat')bubble.append(el('small',PRISM_TOOLS[resolvePrismTool(item.task)].label,'prism-task-tag'));
  bubble.append(el('div',item.content));
  if(item.attachment)bubble.append(el('div','Attachment · '+item.attachment.name,'prism-message-file'));
  message.append(bubble);
  if(allowEdit){const controls=el('div',null,'prism-user-actions'),edit=button('Edit','prism-copy');edit.onclick=()=>beginEdit(index);controls.append(edit);message.append(controls);}
  thread.append(message);
 }
 function renderAnswer(item,allowRegenerate){
  const message=el('article',null,'prism-message assistant'),avatar=el('span',null,'prism-avatar');avatar.append(mark());
  const content=el('div',null,'prism-answer'),meta=el('div',null,'prism-meta');meta.append(el('strong','Prism'));
  if(item.mode)meta.append(el('span',AI_MODES[resolveMode(item.mode)].label,'prism-mode-tag'));
  if(item.model)meta.append(el('span',item.model===PRISM_MODELS.ultra.id?'Ultra':'Super','prism-model-tag'));
  const prose=el('div',null,'prism-prose');renderMarkdown(prose,item.content,item.sources||[]);content.append(meta,prose);
  const sources=sourceList(item.sources);if(sources)content.append(sources);
  const actions=el('div',null,'prism-response-actions'),download=button('Download','prism-copy');download.onclick=()=>downloadText(item.content);actions.append(copyButton(item.content,'Copy response'),download);
  if(allowRegenerate){const regenerate=button('Regenerate','prism-copy');regenerate.onclick=()=>run('regenerate');actions.append(regenerate);}
  content.append(actions);message.append(avatar,content);thread.append(message);
 }
 function draw(force=false){
  if(!section.isConnected)return;
  updateEditor();if(task!=='chat'){streamNode=null;drawEditor();return;}
  const near=log.scrollHeight-log.scrollTop-log.clientHeight<100,oldTop=log.scrollTop;
  streamNode=null;thread.replaceChildren();section.classList.toggle('prism-empty',!history.length&&!busy&&loaded);
  if(!history.length&&!busy&&loaded)renderWelcome();
  const visible=busy&&pendingUser&&pendingAction!=='send'?history.slice(0,-2):history;
  for(const [index,item] of visible.entries()){
   if(item.role==='user')renderUser(item,index,!busy&&canRevise()&&index===history.length-2);
   else if(item.role==='assistant')renderAnswer(item,!busy&&canRevise()&&index===history.length-1);
  }
  if(pendingUser&&busy)renderUser(pendingUser,-1,false);
  if(busy){
   const waiting=el('article',null,'prism-message assistant'),avatar=el('span',null,'prism-avatar'),answer=el('div',null,'prism-answer'),meta=el('div',null,'prism-meta');avatar.append(mark());
   meta.append(el('strong','Prism'),el('span',pendingLabel||'Working…','prism-mode-tag'));streamNode=el('div',pendingText,'prism-prose prism-stream-text');
   if(!pendingText){const dots=el('span',null,'prism-dots');for(let i=0;i<3;i++)dots.append(el('i'));streamNode.append(dots);}
   answer.append(meta,streamNode);waiting.append(avatar,answer);thread.append(waiting);
  }
  if(force||near)scrollBottom();else log.scrollTop=oldTop;
  jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;
 }
 log.addEventListener('scroll',()=>{jump.hidden=log.scrollHeight-log.scrollTop-log.clientHeight<100;});jump.onclick=scrollBottom;
 function drawChats(){
  const query=chatSearch.value.trim().toLowerCase();chatList.replaceChildren();
  for(const item of chats.filter(item=>item.title.toLowerCase().includes(query))){
   const b=button(item.title,'prism-chat-item');b.dataset.chat=item.id;b.title=item.title;b.setAttribute('aria-current',item.id===chat?'page':'false');b.disabled=busy||item.id===chat;
   b.onclick=()=>changeChat('select',item.id);chatList.append(b);
  }
  if(!chatList.children.length)chatList.append(el('p',query?'No matching conversations.':'No saved conversations.','prism-side-empty'));
  title.textContent=chats.find(item=>item.id===chat)?.title||'New chat';
 }
 chatSearch.oninput=drawChats;
 function applyChat(data,restoreDraft=true){
  if(restoreDraft)editorFailure='';
  chat=data.chat;chats=data.chats;history=data.messages;revision=data.revision;loaded=true;
  if(restoreDraft)input.value=account.drafts?.[chat]||'';
  drawChats();draw(true);
 }
 async function load(restoreDraft=true){applyChat(await api('/api/account/ai'),restoreDraft);}
 async function initialize(){
  const previous=inflight.get(user.id);
  if(previous){busy=true;pendingLabel='Finishing your previous request…';updateControls();draw(true);try{await previous;}catch{}busy=false;if(!section.isConnected)return;}
  try{
   const [,status]=await Promise.all([load(),api('/api/ai/status')]);if(!section.isConnected)return;
   available=status.ai;notice.textContent=available?'':'Prism is not configured yet. Contact an administrator.';
  }catch(e){
   if(!section.isConnected)return;notice.replaceChildren(el('span',e.message));const retry=button('Retry');retry.onclick=()=>{notice.textContent='Connecting…';initialize();};notice.append(retry);
  }finally{if(section.isConnected){updateControls();draw(true);}}
 }
 function clearComposer(){editing=false;previousDraft=null;input.value='';}
 async function changeChat(action,target){
  if(busy||!loaded)return;
  if(editing&&action!=='delete'&&!confirm('Switch conversations? Your unsent edit will be discarded.'))return;
  if(action==='delete'&&!confirm('Delete this conversation and its saved messages and attachments?'))return;
  const oldChat=chat;account.saveDraft?.(chat,editing?previousDraft?.text||'':input.value);
  busy=true;updateControls();notice.textContent='';
  try{
   const data=await api('/api/account/ai',{action,chat:target,revision});clearComposer();applyChat(data);
   if(action==='delete'){account.saveDraft?.(oldChat,'');if(chat===oldChat)input.value='';}
   if(!collapsed&&matchMedia('(max-width: 760px)').matches){collapsed=true;showSidebar();}
  }catch(e){notice.textContent=e.message;}
  finally{busy=false;drawChats();updateControls();draw(true);}
 }
 reset.onclick=()=>changeChat('create');removeChat.onclick=()=>changeChat('delete',chat);
 function beginEdit(index){
  if(busy||!canRevise()||index!==history.length-2)return;
  const item=history[index];
  if(!editing)previousDraft={text:input.value,task};
  editing=true;input.value=item.content;setTask(item.task||'chat');updateControls();input.focus();input.setSelectionRange(input.value.length,input.value.length);
 }
 cancelEdit.onclick=()=>{
  const saved=previousDraft;editing=false;previousDraft=null;input.value=saved?.text||'';setTask(saved?.task||'chat');account.saveDraft?.(chat,input.value);updateControls();input.focus();
 };
 input.addEventListener('input',()=>{editorFailure='';if(!editing)account.saveDraft?.(chat,input.value);updateControls();if(task!=='chat')drawEditor();});
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&(task==='chat'||e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();if(!send.disabled)form.requestSubmit();}});
 form.onsubmit=e=>{e.preventDefault();if(!send.disabled)run(editing?'edit':'send');};
 async function run(action){
  if(busy||!loaded||!available||inflight.has(user.id))return;
  const oldUser=history.at(-2),retry=action==='regenerate';
  if(retry&&!canRevise())return;
  const chosenTask=retry?resolvePrismTool(oldUser.task):task,content=retry?oldUser.content:input.value.trim();
  if(!content)return;
  const sentChat=chat,originalText=input.value;
  editorFailure='';pendingUser={role:'user',content,task:chosenTask};pendingAction=action;
  busy=true;abortActive=new AbortController();const controller=abortActive;pendingText='';pendingLabel=selectedMode==='instant'?'Responding…':'Thinking…';
  notice.textContent='';if(!retry&&!editing)account.saveDraft?.(sentChat,originalText);updateControls();draw(true);
  const payload={content,chat:sentChat,revision,action,task:chosenTask,settings,mode:selectedMode,refine:chosenTask==='humanize'&&refine.checked,...(chosenTask==='humanize'?{humanizer:{depth:depth.value,sample:sample.value}}:{})};
  const request=(async()=>{
   try{
    const result=await requestPrism(payload,{signal:controller.signal,onDelta(text){
     pendingText+=text;if(!streamNode||!section.isConnected)return;const near=log.scrollHeight-log.scrollTop-log.clientHeight<100;streamNode.textContent=pendingText;if(task!=='chat'){streamNode.classList.remove('is-placeholder');editorCounts();}else if(near)scrollBottom();
    }});
    history=result.messages;revision=result.revision;chats=result.chats;drawChats();
    if(!retry){clearComposer();if(chosenTask!=='chat')input.value=content;account.saveDraft?.(sentChat,input.value);}
    notice.textContent=result.truncated?'Response reached its limit. Ask Prism to continue.':'';
   }catch(e){
    notice.textContent=controller.signal.aborted?'Response stopped. Completed messages are kept.':e.message;
    if(chosenTask!=='chat')editorFailure=notice.textContent;
    try{await load(false);}catch{}
    if(!retry){input.value=originalText;if(!editing)account.saveDraft?.(sentChat,originalText);}
   }
  })();
  inflight.set(user.id,request);
  try{await request;}finally{
   if(inflight.get(user.id)===request)inflight.delete(user.id);busy=false;pendingUser=null;pendingText='';abortActive=null;
   if(section.isConnected){drawChats();updateControls();draw();if(!matchMedia('(pointer:coarse)').matches)input.focus();}
  }
 }
 setTask('chat');drawChats();updateControls();draw(true);initialize();
}
