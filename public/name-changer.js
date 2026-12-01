import {DEFAULT_TAB_ICON,normalizeTabTitle,normalizeTabIcon,faviconDomain} from './tab-appearance.js';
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
export function mountNameChanger(parent,{api,getPreferences,updatePreferences}){
 const wrap=el('div',null,'name-changer'),p=getPreferences();parent.append(wrap);
 let selected=p.tabIcon||'',busy=false;
 const preview=el('div',null,'name-preview'),tab=el('div',null,'name-preview-tab'),img=el('img'),title=el('span'),close=el('span','×','name-preview-close');img.alt='';tab.append(img,title,close);preview.append(tab);wrap.append(el('p','TAB PREVIEW','name-caption'),preview);
 const name=el('input',null,'name-input');name.type='text';name.maxLength=80;name.value=p.tabTitle||'Chroma';name.placeholder='Chroma';name.setAttribute('aria-label','Tab title');
 const nameLabel=el('label',null,'name-field');nameLabel.append(el('span','Tab title'),name);wrap.append(nameLabel);
 const iconSection=el('div',null,'name-finder'),iconHeading=el('h4','Favicon finder'),desc=el('p','Enter a public website domain or paste its URL. Only the domain is sent to the favicon provider.');iconSection.append(iconHeading,desc);
 const finder=el('form',null,'name-finder-form'),domain=el('input',null,'name-input');domain.placeholder='example: wikipedia.org';domain.type='text';domain.maxLength=2048;domain.autocomplete='off';domain.spellcheck=false;domain.setAttribute('aria-label','Website domain or URL');const find=el('button','Find favicon','pref-button');find.type='submit';finder.append(domain,find);iconSection.append(finder);
 const result=el('div',null,'name-result');result.hidden=true;iconSection.append(result);
 const upload=el('input',null,'pref-png-input');upload.type='file';upload.accept='image/png,.png';upload.setAttribute('aria-label','Upload favicon PNG');
 const uploadButton=button('Upload PNG',()=>upload.click()),clear=button('Default icon',()=>{selected='';result.hidden=true;draw();note('Default icon selected.');});const choices=el('div',null,'name-actions');choices.append(upload,uploadButton,clear);iconSection.append(choices);wrap.append(iconSection);
 const actions=el('div',null,'name-actions name-save-actions'),save=button('Save changes',async()=>{await persist(normalizeTabTitle(name.value),selected);}),reset=button('Reset to Chroma',async()=>{name.value='Chroma';selected='';result.hidden=true;draw();await persist('Chroma','');});save.classList.add('name-primary');actions.append(save,reset);wrap.append(actions);
 const status=el('p',null,'name-status');status.setAttribute('role','status');wrap.append(status);
 function note(message,error=false){status.textContent=message;status.classList.toggle('error',error);}
 function draw(){img.src=selected||DEFAULT_TAB_ICON;title.textContent=normalizeTabTitle(name.value);}
 function lock(value){busy=value;for(const node of [name,domain,find,uploadButton,clear,save,reset])node.disabled=value;for(const node of result.querySelectorAll('button'))node.disabled=value;}
 async function persist(tabTitle,tabIcon){if(busy)return;lock(true);note('Saving to your account…');try{const ok=await updatePreferences({tabTitle,tabIcon});note(ok?'Saved to your account.':'Not synced yet. Your changes will retry with account sync.',!ok);}catch(e){note(e.message,true);}finally{lock(false);}}
 name.oninput=draw;
 finder.onsubmit=async e=>{
  e.preventDefault();if(busy)return;const host=faviconDomain(domain.value);if(!host){note('Enter a public website domain or URL.',true);return;}
  lock(true);result.hidden=true;note('Finding favicon…');
  try{const found=await api('/api/account/favicon',{domain:host}),icon=normalizeTabIcon(found.icon);if(!icon)throw Error('No usable favicon found.');
   result.replaceChildren();const image=el('img');image.src=icon;image.alt='';const label=el('span',found.domain);const use=button('Use icon',()=>{selected=icon;draw();note('Icon selected. Save changes to apply it.');});result.append(image,label,use);result.hidden=false;note('Favicon found.');
  }catch(e){note(e.message,true);}finally{lock(false);}
 };
 upload.onchange=async()=>{const file=upload.files?.[0];if(!file||busy)return;lock(true);try{selected=await pngFromFile(file);result.hidden=true;draw();note('PNG selected. Save changes to apply it.');}catch(e){note(e.message,true);}finally{upload.value='';lock(false);}};
 draw();
}
