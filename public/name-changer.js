import {normalizeCloakerPresets,MAX_CLOAKER_PRESETS} from './account-state.js';
import {DEFAULT_TAB_ICON,normalizeTabTitle,normalizeTabIcon,faviconDomain,displayTabTitle} from './tab-appearance.js';
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
function button(text,action){const b=el('button',text,'pref-button');b.type='button';b.onclick=action;return b;}
async function pngFromFile(file){
 if(!file||file.size>1024*1024||!(/\.png$/i.test(file.name)||file.type==='image/png'))throw Error('Choose a PNG up to 1 MiB.');
 const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Unable to read PNG.'));r.readAsDataURL(file);});
 const image=new Image();image.src=data;await image.decode();
 if(image.naturalWidth>4096||image.naturalHeight>4096)throw Error('Choose an image no larger than 4096 × 4096.');
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;const ctx=canvas.getContext('2d');
 const scale=64/Math.max(image.naturalWidth,image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;ctx.drawImage(image,(64-w)/2,(64-h)/2,w,h);
 const icon=normalizeTabIcon(canvas.toDataURL('image/png'));if(!icon)throw Error('Unable to prepare favicon.');return icon;
}
function rasterizePreview(image){const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const scale=64/Math.max(image.naturalWidth,image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;canvas.getContext('2d').drawImage(image,(64-w)/2,(64-h)/2,w,h);const icon=normalizeTabIcon(canvas.toDataURL('image/png'));if(!icon)throw Error('Could not prepare this icon.');return icon;}
export function mountNameChanger(parent,{api,getPreferences,updatePreferences,user}){
 const wrap=el('div',null,'name-changer cloaker-workspace'),p=getPreferences();
 const editor=el('section',null,'cloak-editor'),presetsColumn=el('aside',null,'cloak-presets-column'),editorHead=el('header',null,'cloak-card-head');
 editorHead.append(el('h2','Tab appearance'),el('p','Choose how your browser tab looks.'));
 editor.append(editorHead);wrap.append(editor,presetsColumn);parent.append(wrap);
 let selected=p.tabIcon||'',busy=false,saveVersion=0;
 const preview=el('div',null,'name-preview'),tab=el('div',null,'name-preview-tab'),img=el('img'),title=el('span'),close=el('span','×','name-preview-close');img.alt='';tab.append(img,title,close);preview.append(tab);const previewFrame=el('div',null,'cloak-browser-preview'),chrome=el('div',null,'cloak-preview-bar'),dots=el('span',null,'cloak-preview-dots');
 for(let i=0;i<3;i++)dots.append(el('i'));
 chrome.append(dots,el('span','Live preview','cloak-preview-label'));previewFrame.append(chrome,preview);editor.append(previewFrame);
 const name=el('input',null,'name-input');name.type='text';name.maxLength=80;name.value=p.tabTitle??'Chroma';name.placeholder='Chroma';name.setAttribute('aria-label','Tab title');
 const nameLabel=el('label',null,'name-field');nameLabel.append(el('span','Tab title'),name);const titleRow=el('div',null,'cloak-title-row'),blank=button('Blank title',()=>{name.value=' ';draw();persist({tabTitle:' '});});
 blank.classList.add('cloak-quiet');titleRow.append(name,blank);nameLabel.replaceChildren(el('span','Tab title'),titleRow);editor.append(nameLabel);
 const saved=el('section',null,'cloaker-saved'),savedHead=el('div',null,'cloaker-saved-head'),savedCount=el('small'),savedList=el('div',null,'cloaker-saved-list'),saveForm=el('form',null,'cloaker-save-form'),presetName=el('input',null,'name-input'),saveButton=el('button','Save preset','pref-button');
 presetName.type='text';presetName.maxLength=60;presetName.required=true;presetName.placeholder='Preset name';presetName.setAttribute('aria-label','Preset name');saveButton.type='submit';
 savedHead.append(el('h2','My presets'),savedCount);saveForm.append(presetName,saveButton);saved.append(savedHead,el('p','Save your current appearance for later.','name-autosave'),saveForm,savedList);presetsColumn.append(saved);
 let editingId=null;
 function currentPresets(){return normalizeCloakerPresets(getPreferences().cloakerPresets);}
 function commitPresets(next){
  const valid=normalizeCloakerPresets(next);
  if(valid.length!==next.length){note('Preset storage is full. Delete a preset or use a smaller icon.',true);return false;}
  persist({cloakerPresets:valid});editingId=null;presetName.value='';saveButton.textContent='Save preset';draw();return true;
 }
 saveForm.onsubmit=e=>{
  e.preventDefault();if(busy)return;
  const label=presetName.value.trim();if(!label){note('Enter a preset name.',true);return;}
  const entries=currentPresets();
  if(!editingId&&entries.length>=MAX_CLOAKER_PRESETS){note('Delete a preset before adding another.',true);return;}
  if(editingId){
   commitPresets(entries.map(item=>item.id===editingId?{...item,name:label}:item));return;
  }
  commitPresets([...entries,{id:crypto.randomUUID(),name:label,tabTitle:normalizeTabTitle(name.value),tabIcon:selected}]);
 };
 function paintSaved(){
  const entries=currentPresets();savedCount.textContent=entries.length+' / '+MAX_CLOAKER_PRESETS;savedList.replaceChildren();
  if(!entries.length){savedList.append(el('p','No presets yet. Customize your tab and save your first one.','cloaker-empty'));return;}
  for(const item of entries){
   const row=el('div',null,'cloaker-saved-row'),apply=button('',()=>{
    if(busy)return;name.value=item.tabTitle;selected=item.tabIcon;result.hidden=true;draw();persist({tabTitle:item.tabTitle,tabIcon:item.tabIcon});
   }),icon=el('img'),copy=el('span',null,'cloaker-saved-copy');
   apply.className='cloaker-preset-apply';icon.src=item.tabIcon||DEFAULT_TAB_ICON;icon.alt='';copy.append(el('strong',item.name),el('small',item.tabTitle.trim()||'Blank title'));apply.append(icon,copy);
   apply.setAttribute('aria-label','Apply '+item.name);apply.setAttribute('aria-pressed',String(item.tabTitle===normalizeTabTitle(name.value)&&item.tabIcon===selected));
   const rename=button('Rename',()=>{editingId=item.id;presetName.value=item.name;saveButton.textContent='Save name';presetName.focus();presetName.select();});
   const overwrite=button('Update',()=>{if(busy)return;commitPresets(currentPresets().map(p=>p.id===item.id?{...p,tabTitle:normalizeTabTitle(name.value),tabIcon:selected}:p));});overwrite.title='Replace this preset with the current title and icon';
   const remove=button('Delete',()=>{if(confirm('Delete preset "'+item.name+'"?'))commitPresets(currentPresets().filter(p=>p.id!==item.id));});
   const buttons=el('div',null,'cloaker-saved-actions');buttons.append(rename,overwrite,remove);row.append(apply,buttons);savedList.append(row);
  }
 }
 const shared=el('section',null,'cloaker-saved'),sharedHead=el('div',null,'cloaker-saved-head'),sharedCount=el('small'),sharedList=el('div',null,'cloaker-saved-list'),sharedStatus=el('p','Loading shared presets…','name-autosave');
 const admin=user?.role==='admin',publishForm=el('form',null,'cloaker-save-form'),publishName=el('input',null,'name-input'),publishButton=el('button','Publish preset','pref-button');
 publishName.type='text';publishName.maxLength=60;publishName.required=true;publishName.placeholder='Shared preset name';publishName.setAttribute('aria-label','Shared preset name');publishButton.type='submit';publishForm.append(publishName,publishButton);
 const refresh=button('Refresh',()=>loadShared());
 sharedHead.append(el('h2','Shared presets'),sharedCount,refresh);shared.append(sharedHead,sharedStatus);
 if(admin){shared.classList.add('cloak-admin-presets');shared.append(publishForm);}
 shared.append(sharedList);presetsColumn.append(shared);
 let sharedEntries=[],sharedRevision=0,sharedBusy=false,sharedReady=false,renameId=null;
 function paintShared(){
  sharedCount.textContent=sharedEntries.length+' / '+MAX_CLOAKER_PRESETS;
  publishButton.disabled=sharedBusy||!sharedReady||busy;refresh.disabled=sharedBusy;
  sharedList.replaceChildren();
  if(!sharedEntries.length&&sharedReady)sharedList.append(el('p','No published presets yet.','cloaker-empty'));
  for(const item of sharedEntries){
   const row=el('div',null,'cloaker-saved-row'),apply=button('',()=>{
    if(busy)return;name.value=item.tabTitle;selected=item.tabIcon;result.hidden=true;draw();persist({tabTitle:item.tabTitle,tabIcon:item.tabIcon});
   }),icon=el('img'),copy=el('span',null,'cloaker-saved-copy');
   apply.className='cloaker-preset-apply';icon.src=item.tabIcon||DEFAULT_TAB_ICON;icon.alt='';copy.append(el('strong',item.name),el('small',item.tabTitle.trim()||'Blank title'));apply.append(icon,copy);
   apply.setAttribute('aria-label','Apply shared preset '+item.name);apply.setAttribute('aria-pressed',String(item.tabTitle===normalizeTabTitle(name.value)&&item.tabIcon===selected));row.append(apply);
   if(admin){
    const controls=el('div',null,'cloaker-saved-actions');
    const rename=button('Rename',()=>{renameId=item.id;publishName.value=item.name;publishButton.textContent='Save name';publishName.focus();});
    const update=button('Update',()=>{if(!busy)saveShared(sharedEntries.map(p=>p.id===item.id?{...p,tabTitle:normalizeTabTitle(name.value),tabIcon:selected}:p));});
    const remove=button('Unpublish',()=>{if(confirm('Remove this preset for everyone?'))saveShared(sharedEntries.filter(p=>p.id!==item.id));});
    for(const b of [rename,update,remove])b.disabled=sharedBusy;
    controls.append(rename,update,remove);row.append(controls);
   }
   sharedList.append(row);
  }
 }
 function acceptShared(data){sharedEntries=normalizeCloakerPresets(data.presets);sharedRevision=data.revision;sharedReady=true;}
 async function loadShared(){
  if(sharedBusy)return;sharedBusy=true;paintShared();
  try{acceptShared(await api('/api/account/state?cloaker=shared'));sharedStatus.textContent=admin?'Publish an appearance for everyone to choose.':'Appearances published by Chroma admins.';}
  catch(e){sharedStatus.textContent=e.message;sharedReady=false;}
  finally{sharedBusy=false;if(wrap.isConnected)paintShared();}
 }
 async function saveShared(next){
  if(!admin||sharedBusy||!sharedReady)return;
  const valid=normalizeCloakerPresets(next);
  if(valid.length!==next.length){sharedStatus.textContent='Shared library is full. Remove a preset or use a smaller icon.';return;}
  sharedBusy=true;paintShared();
  try{acceptShared(await api('/api/account/state',{slot:'shared-cloaker',value:{presets:valid,revision:sharedRevision}}));renameId=null;publishName.value='';publishButton.textContent='Publish preset';sharedStatus.textContent='Shared library updated.';}
  catch(e){sharedStatus.textContent=e.message;if(e.status===409)sharedReady=false;}
  finally{sharedBusy=false;if(wrap.isConnected)paintShared();}
 }
 publishForm.onsubmit=e=>{
  e.preventDefault();if(!admin||busy)return;const label=publishName.value.trim();if(!label)return;
  if(renameId){saveShared(sharedEntries.map(item=>item.id===renameId?{...item,name:label}:item));return;}
  saveShared([...sharedEntries,{id:crypto.randomUUID(),name:label,tabTitle:normalizeTabTitle(name.value),tabIcon:selected}]);
 };
 const library=el('section',null,'name-finder name-library'),libraryHeading=el('h4','Favicon picker'),libraryForm=el('form',null,'name-finder-form'),query=el('input',null,'name-input'),category=el('select',null,'pref-select'),searchIcons=el('button','Search','pref-button');
 query.type='search';query.placeholder='Search brands or icons';query.maxLength=80;query.setAttribute('aria-label','Search icon library');
 for(const [value,label] of [['brands','Brand logos'],['all','All icons']]){const o=el('option',label);o.value=value;category.append(o);}category.setAttribute('aria-label','Icon category');searchIcons.type='submit';libraryForm.append(query,category,searchIcons);
 const libraryGrid=el('div',null,'name-library-grid'),libraryStatus=el('p','Browse the Iconify library or search for a specific icon.','name-library-status');libraryStatus.setAttribute('role','status');
 const loadMore=button('Browse icons',()=>loadLibrary(false));const moreRow=el('div',null,'name-actions');moreRow.append(loadMore);
 library.append(libraryHeading,el('p','Search Iconify and select an icon to apply it.'),libraryForm,libraryStatus,libraryGrid,moreRow);
 let libraryBusy=false,libraryVersion=0,nextOffset=0,lastQuery='',lastCategory='brands';
 async function loadLibrary(reset){
  if(libraryBusy)return;const version=++libraryVersion;
  if(reset){nextOffset=0;libraryGrid.replaceChildren();lastQuery=query.value.trim();lastCategory=category.value;}
  else if(!libraryGrid.children.length&&nextOffset===0){lastQuery=query.value.trim();lastCategory=category.value;}
  if(nextOffset===null)return;
  libraryBusy=true;searchIcons.disabled=loadMore.disabled=true;libraryStatus.textContent='Loading icons…';
  try{
   const data=await api('/api/account/icon-library',{query:lastQuery,category:lastCategory,offset:nextOffset});
   if(version!==libraryVersion||!wrap.isConnected)return;
   for(const entry of data.icons||[]){
    if(typeof entry.id!=='string'||typeof entry.preview!=='string'||!/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(entry.preview)||entry.preview.length>66000)continue;
    const label=entry.id.split(':').at(-1).replaceAll('-',' '),image=el('img');image.src=entry.preview;image.alt='';image.loading='lazy';
    const pick=button('',()=>{try{if(!image.complete||!image.naturalWidth){note('Icon is still loading.',true);return;}selected=rasterizePreview(image);for(const node of libraryGrid.children)node.setAttribute('aria-pressed',String(node===pick));draw();persist({tabIcon:selected});}catch(e){note(e.message,true);}});pick.className='name-library-icon';pick.title=entry.id;pick.setAttribute('aria-label','Use '+label+' icon');pick.setAttribute('aria-pressed','false');pick.append(image,el('span',label));libraryGrid.append(pick);
   }
   nextOffset=data.next;loadMore.textContent='Load more';loadMore.hidden=nextOffset===null;libraryStatus.textContent=libraryGrid.children.length?libraryGrid.children.length+' icons shown':'No icons found. Try another search.';
  }catch(e){libraryStatus.textContent=e.message;loadMore.hidden=false;}
  finally{libraryBusy=false;searchIcons.disabled=loadMore.disabled=false;}
 }
 libraryForm.onsubmit=e=>{e.preventDefault();loadMore.hidden=false;loadLibrary(true);};
 category.onchange=()=>{loadMore.hidden=false;loadLibrary(true);};
 const iconSection=el('div',null,'name-finder'),iconHeading=el('h4','Favicon finder'),desc=el('p','Enter a public website domain or paste its URL. Only the domain is sent to the favicon provider.');iconSection.append(iconHeading,desc);
 const finder=el('form',null,'name-finder-form'),domain=el('input',null,'name-input');domain.placeholder='example: wikipedia.org';domain.type='text';domain.maxLength=2048;domain.autocomplete='off';domain.spellcheck=false;domain.setAttribute('aria-label','Website domain or URL');const find=el('button','Find favicon','pref-button');find.type='submit';finder.append(domain,find);iconSection.append(finder);
 const result=el('div',null,'name-result');result.hidden=true;iconSection.append(result);
 const upload=el('input',null,'pref-png-input');upload.type='file';upload.accept='image/png,.png';upload.setAttribute('aria-label','Upload favicon PNG');
 const uploadButton=button('Upload PNG',()=>upload.click()),clear=button('Default icon',()=>{selected='';result.hidden=true;draw();persist({tabIcon:''});});const choices=el('div',null,'name-actions');choices.append(upload,uploadButton,clear);iconSection.append(choices);
 const faviconHead=el('div',null,'cloak-icon-head'),faviconPreview=el('img');faviconPreview.alt='Current favicon';
 const faviconText=el('div');faviconText.append(el('strong','Favicon'),el('small','Select an icon or upload your own.'));
 faviconHead.append(faviconPreview,faviconText,clear);editor.append(faviconHead);
 const iconTabs=el('div',null,'cloak-icon-tabs'),iconPanels=el('div',null,'cloak-icon-panels'),uploadPanel=el('section',null,'cloak-upload-panel');
 uploadPanel.append(el('p','Use a PNG image up to 1 MiB. It will be resized to fit your tab.'),upload,uploadButton);
 const methods=[['search','Search icons',library],['website','Website URL',iconSection],['upload','Upload',uploadPanel]],methodButtons=new Map();
 iconHeading.hidden=true;libraryHeading.hidden=true;choices.hidden=true;
 for(const [id,label,panel] of methods){
  const b=button(label,()=>selectMethod(id));b.className='cloak-icon-tab';b.setAttribute('aria-pressed','false');
  methodButtons.set(id,b);iconTabs.append(b);iconPanels.append(panel);
 }
 function selectMethod(id){
  for(const [key,,panel] of methods){panel.hidden=key!==id;methodButtons.get(key).setAttribute('aria-pressed',String(key===id));}
 }
 editor.append(iconTabs,iconPanels);selectMethod('search');
 const actions=el('div',null,'name-actions name-save-actions'),reset=button('Reset to Chroma',()=>{name.value='Chroma';selected='';result.hidden=true;draw();persist({tabTitle:'Chroma',tabIcon:''});});const applyNow=button('Apply & sync',()=>persist({tabTitle:normalizeTabTitle(name.value),tabIcon:selected}));actions.append(applyNow,reset);editor.append(actions);
 const status=el('p',null,'name-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');actions.prepend(status);
 function note(message,error=false){status.textContent=message;status.classList.toggle('error',error);}
 function draw(){img.src=selected||DEFAULT_TAB_ICON;title.textContent=displayTabTitle(name.value);faviconPreview.src=selected||DEFAULT_TAB_ICON;paintSaved();paintShared();}
 function lock(value){busy=value;saveButton.disabled=value;publishButton.disabled=value||sharedBusy||!sharedReady;for(const node of [domain,find,uploadButton,clear,reset,applyNow])node.disabled=value;for(const node of result.querySelectorAll('button'))node.disabled=value;}
 // updatePreferences applies the browser title/icon before its first await.
 // Typing uses the shared debounced account sync, even if the settings view closes.
 async function persist(patch,immediate=true){
  const version=++saveVersion;note(immediate?'Saving…':'Changes pending');
  try{const ok=await updatePreferences(patch,immediate);if(version===saveVersion)note(immediate?(ok?'Saved to your account':'Sync pending · use Retry if needed'):'Autosave queued',immediate&&!ok);}
  catch(e){if(version===saveVersion)note(e.message,true);}
 }
 name.oninput=()=>{draw();persist({tabTitle:normalizeTabTitle(name.value)},false);};
 finder.onsubmit=async e=>{
  e.preventDefault();if(busy)return;const host=faviconDomain(domain.value);if(!host){note('Enter a public website domain or URL.',true);return;}
  lock(true);result.hidden=true;note('Finding favicon…');
  try{const found=await api('/api/account/favicon',{domain:host}),icon=normalizeTabIcon(found.icon);if(!icon)throw Error('No usable favicon found.');
   result.replaceChildren();const image=el('img');image.src=icon;image.alt='';const label=el('span',found.domain);const use=button('Use icon',()=>{selected=icon;draw();persist({tabIcon:icon});});result.append(image,label,use);result.hidden=false;note('Favicon found.');
  }catch(e){note(e.message,true);}finally{lock(false);}
 };
 upload.onchange=async()=>{const file=upload.files?.[0];if(!file||busy)return;lock(true);try{selected=await pngFromFile(file);result.hidden=true;draw();persist({tabIcon:selected});}catch(e){note(e.message,true);}finally{upload.value='';lock(false);}};
 draw();
 note('Changes sync to your account');
 loadShared();
}
