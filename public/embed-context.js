// Same-origin wrappers use the normal session; external wrappers use separate
// partitioned sessions. Both receive the authenticated account's real role.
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
