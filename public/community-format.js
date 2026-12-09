// Keep message grouping independent of rendering and network refreshes.
export function localDay(value){
 const date=new Date(value);return Number.isFinite(date.getTime())?[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-'):'';
}
export function groupMessage(previous,item){
 if(!previous||previous.userId!==item.userId||previous.role!==item.role||!localDay(item.createdAt)||localDay(previous.createdAt)!==localDay(item.createdAt))return false;
 const elapsed=Date.parse(item.createdAt)-Date.parse(previous.createdAt);
 return elapsed>=0&&elapsed<=300000;
}

export function messageText(value,username){
 const p=document.createElement('p'),pattern=/(^|[^a-zA-Z0-9_@])(@[a-zA-Z0-9_]{3,20})(?![a-zA-Z0-9_])/g;
 let last=0;for(const match of value.matchAll(pattern)){const start=match.index+match[1].length;p.append(document.createTextNode(value.slice(last,start)));const tag=document.createElement('span');tag.textContent=match[2];tag.className='mention'+(match[2].slice(1).toLowerCase()===username.toLowerCase()?' mention-me':'');p.append(tag);last=start+match[2].length;}p.append(document.createTextNode(value.slice(last)));return p;
}
