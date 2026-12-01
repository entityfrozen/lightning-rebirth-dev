// A same-origin wrapper can use the normal session. Never trust an inaccessible
// ancestor: third-party embeddings continue to use member-only cookies.
export function isExternalEmbed(win=window){
 try{
  let frame=win;
  while(frame!==frame.top){
   const parent=frame.parent;if(parent===frame)return true;
   if(parent.origin!==win.origin||!parent.document)return true;
   frame=parent;
  }
  return false;
 }catch{return true;}
}
