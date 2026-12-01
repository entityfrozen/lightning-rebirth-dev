// Keep message grouping independent of rendering and network refreshes.
export function localDay(value){
 const date=new Date(value);return Number.isFinite(date.getTime())?[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-'):'';
}
export function groupMessage(previous,item){
 if(!previous||previous.userId!==item.userId||previous.role!==item.role||!localDay(item.createdAt)||localDay(previous.createdAt)!==localDay(item.createdAt))return false;
 const elapsed=Date.parse(item.createdAt)-Date.parse(previous.createdAt);
 return elapsed>=0&&elapsed<=300000;
}
