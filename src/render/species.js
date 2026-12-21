// The eight scans, in the order of their rows in the tree pictures. Heights
// and widths are fractions of the side of one picture.
export const species=Object.freeze([
  {name:'pine-a',tall:1,wide:.44},{name:'pine-b',tall:1,wide:.55},{name:'pine-c',tall:1,wide:.5},
  {name:'cypress-a',tall:.812,wide:.96},{name:'cypress-b',tall:.851,wide:.84},{name:'oak',tall:.978,wide:.92},
  {name:'cypress-c',tall:.56,wide:.92},{name:'scrub',tall:.592,wide:1}
])
export const MAX_NEAR=30

// Monterey pine stands behind the inland holes, cypress along the cliffs and
// live oak on the drier banks. Anything below head height is scrub.
export function chooseSpecies(kind,h,w,pick,coastal=false){
  if(kind==='scrub'||h<2.6)return 7
  if(kind==='pine')return Math.floor(pick*3)
  if(kind==='oak')return pick<.72?5:4
  if(kind==='cypress')return pick<.5?3:pick<.8?6:4
  if(h<4.6)return pick<.45?7:pick<.8?6:5
  const slim=w/h<.8
  const pine=(coastal?.24:.52)+(slim?.22:0)+(h>13?.12:0)
  if(pick<pine)return Math.floor(pick/pine*3)
  const rest=(pick-pine)/(1-pine)
  return coastal?(rest<.5?3:rest<.76?6:rest<.9?4:5):(rest<.38?3:rest<.6?4:rest<.9?5:6)
}

// Scale a scan to the surveyed height. Stretch it sideways only as far as
// the eye forgives.
export function proportions(row,h,w){
  const {tall,wide}=species[row]
  const height=h/tall
  return {tall:height,across:Math.min(1.34*height,Math.max(.76*height,w/wide))}
}
