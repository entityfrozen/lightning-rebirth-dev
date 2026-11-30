// Scramjet's upstream public-suffix fetch goes through its remote BareClient.
// The PSL is public data, not a user browsing request; use a verified local copy.
export function useLocalSuffixList(source){
 const needle='e.fetch("https://publicsuffix.org/list/public_suffix_list.dat")';
 const replacement='globalThis.fetch(new URL("/assets/scramjet/public_suffix_list.dat",globalThis.location.origin)).then(response=>{if(!response.ok)throw Error("Local public suffix list unavailable: "+response.status);return response})';
 if(source.split(needle).length!==2)throw Error('Scramjet PSL fetch changed upstream; review the local PSL patch.');
 return source.replace(needle,replacement);
}
