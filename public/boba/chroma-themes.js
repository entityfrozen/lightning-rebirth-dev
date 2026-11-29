// Theme names are independent of the old palette identifiers stored by accounts.
export const chromaThemes=[
 ['dark','Dark','Solid graphite surfaces.'],
 ['glassmorphic','Glassmorphic','Transparent glass with luminous edges.'],
 ['frosted-glass','Frosted Glass','Soft, diffuse glass with a heavier blur.']
];
export function resolveChromaTheme(value){
 return chromaThemes.some(([id])=>id===value)?value:'glassmorphic';
}
