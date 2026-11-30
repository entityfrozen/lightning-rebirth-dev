export const ROBLOX_RELEASE=Date.parse('2026-12-02T00:00:00-05:00');
export function formatCountdown(ms){
 const seconds=Math.max(0,Math.ceil(ms/1000));
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
