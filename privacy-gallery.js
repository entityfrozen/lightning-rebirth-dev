import {randomBytes} from 'node:crypto';
export const MAX_IMAGE=512*1024;
export const MAX_IMAGES=6;
export function decodeImage(value){
 if(typeof value!=='string'||value.length>Math.ceil(MAX_IMAGE/3)*4+64)throw Error('Image must be under 512 KB.');
 const match=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match)throw Error('Choose a PNG, JPEG or WebP image.');
 const bytes=Buffer.from(match[2],'base64'),type=match[1];
 if(bytes.length<16||bytes.length>MAX_IMAGE||bytes.toString('base64')!==match[2])throw Error('Invalid image or size.');
 const valid=type==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217:bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)===bytes.length-8;
 if(!valid)throw Error('The file does not match its image format.');
 return {type,bytes,data:value};
}
export function galleryState(db){
 const current=db.privacyGallery;
 if(!current||!Array.isArray(current.images))return {images:[],selected:null};
 return {images:current.images,selected:current.selected??null};
}
export function galleryView(db,admin=false){
 const {images,selected}=galleryState(db);
 const item=x=>({id:x.id,name:x.name,url:'/api/privacy/image/'+x.id});
 return {selected:images.some(x=>x.id===selected)?selected:null,images:images.filter(x=>admin||x.id===selected).map(item)};
}
export function changeGallery(db,b){
 const current=galleryState(db),next={images:[...current.images],selected:current.selected};
 if(b.action==='add'){
  if(next.images.length>=MAX_IMAGES)throw Error('Remove an image before adding another.');
  const img=decodeImage(b.data),name=typeof b.name==='string'?b.name.trim().slice(0,80):'';
  const id=randomBytes(12).toString('hex');
  next.images.push({id,name:name||'Untitled image',data:img.data});
  next.selected=id;
 }else if(b.action==='select'){
  if(b.id!==null&&!next.images.some(x=>x.id===b.id))throw Error('Image not found.');
  next.selected=b.id;
 }else if(b.action==='remove'){
  if(!next.images.some(x=>x.id===b.id))throw Error('Image not found.');
  next.images=next.images.filter(x=>x.id!==b.id);
  if(next.selected===b.id)next.selected=null;
 }else throw Error('Unknown action.');
 db.privacyGallery=next;
 return galleryView(db,true);
}
