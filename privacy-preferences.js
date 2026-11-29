export const privacyKey=id=>'chroma.privacy.cover.'+String(id);
export function readPrivacy(storage,id){try{return storage.getItem(privacyKey(id))==='on';}catch{return false;}}
export function savePrivacy(storage,id,enabled){try{storage.setItem(privacyKey(id),enabled?'on':'off');return true;}catch{return false;}}
export function shouldCover({enabled,hidden,focused,frameFocused=false}){
 return Boolean(enabled&&(hidden||(!focused&&!frameFocused)));
}
