// Serial writes keep this tab's changes ordered. Independent account slots do
// not overwrite each other. Failed writes remain queued for a retry.
export function createAccountSync(api,onStatus=()=>{}){
 const pending=new Map();let timer=0,running=null;
 function enqueue(slot,value,immediate=false){
  const previous=pending.get(slot);
  pending.set(slot,slot==='workspace'?value:{...previous,...value});
  clearTimeout(timer);
  if(immediate)return flush();
  timer=setTimeout(()=>{flush().catch(()=>{});},450);
  return Promise.resolve();
 }
 async function flush(){
  clearTimeout(timer);
  if(running){await running;if(pending.size)return flush();return true;}
  running=(async()=>{
   while(pending.size){
    const [slot,value]=pending.entries().next().value;pending.delete(slot);
    onStatus('saving');
    try{await api('/api/account/state',{slot,value});}
    catch(error){
     const newer=pending.get(slot);
     pending.set(slot,slot==='workspace'?(newer||value):{...value,...newer});
     onStatus('error',error);throw error;
    }
   }
   onStatus('saved');return true;
  })();
  try{return await running;}finally{running=null;}
 }
 return {enqueue,flush};
}
