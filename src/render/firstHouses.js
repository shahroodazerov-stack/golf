import { facadeBatch } from './facades.js'
import { hamlet } from './house.js'
import { greenPoint } from './woodland.js'

// Homes under the trees of the bank see little of the sky.
const shaded=[.55,.58,.62]

// Slate roofs sit above the shaded hedge. The houses on the
// adjacent hole are in direct sun.
export function firstHouses(scene,c) {
  const {building,finish}=facadeBatch(scene,c),homes=hamlet(scene,c)

  function terrace(){
    const {y,plane,block}=building(16.2,313.08,-Math.PI/2)
    // Plaster return and three tall windows on the shaded end of the
    // terracotta villa. Facing east, this wall catches cool skylight.
    const eaves=5.32-y
    block(0,0,-2.2,eaves,10,6,0x536777,0x4b555d)
    block(-2.94,1.17,-2.2,eaves,4.23,5.42,0x94abb5,0x607483)
    block(-2.94,1.17,eaves-.1,eaves,4.83,6.19,0x564238,0x3b3a32)
    for(let k=0;k<27;k++){
      const l=-5.36+.18*k
      const top=k%3===0?0xb5835f:0xc09371
      plane(top,[l,eaves,4.27],[l+.18,eaves,4.27],
        [l+.18,eaves+1.16,1.17],[l,eaves+1.16,1.17])
      block(l+.06,4.24,eaves-.029,eaves+.051,.09,.11,0x8c5b47,top)
    }
    for(const dx of [-4.43,-3.12,-1.77]){
      block(dx,3.89,eaves-2.64,eaves-.94,.55,.08,0x263742,0x1d2e32)
      block(dx,3.935,eaves-2.54,eaves-1.04,.382,.03,0xc4d2d4,0x758994)
    }
  }

  function house(u,v,turn,width,depth,eave,lit=false){
    const [x,d]=greenPoint(c,u,v)
    homes.cottage(x,d,-.566-turn,{width,depth,eave,style:lit?'ranch':'slate',garden:lit,tint:lit?undefined:shaded})
  }
  terrace()
  house(-40.84,10.37,-.39,16.37,9.6,7.96)
  house(-46.25,33.31,.08,15.55,9.9,8.46)
  house(-37.4,51.2,-.5,14.7,8.3,7.46)
  house(-16,124,-.69,8.2,5.3,3.42,true)
  house(14.6,148,-.27,8.68,5.91,4.57,true)
  house(19,160,.19,10.4,6.2,4.12,true)
  house(87,83,-.78,8.6,6,2.86,true)
  house(105,179,.22,11.6,7.9,4.18,true)
  house(35,161,-.6,9.4,6.8,4.37,true)
  // Looking towards the tee, a row of villas steps down the bank.
  const villa=(x,d,yaw,width,depth,eave,bright)=>homes.cottage(x,d,-yaw,
    {width,depth,eave:Math.max(2.6,eave),style:bright?'mission':'slate',tint:bright?undefined:shaded})
  villa(19.41,295.03,-1.738,13.47,5.02,2.18)
  villa(-21.15,110.8,-2.84,9.13,6.51,4.01,true)
  villa(-23.88,149.4,-2.87,12.32,7.34,4.59)
  villa(-32.74,155.04,-2.89,11.9,6.31,3.86)
  villa(-26.7,176.17,-2.58,13.56,6.1,3.51,true)
  villa(32.77,198.66,-2.95,9.04,5.68,2.58,true)
  // White refreshment tent at the far bend of the adjoining hole.
  const [tx,td]=greenPoint(c,96.7,211)
  const tent=building(tx,td,.97)
  tent.block(0,0,-1.41,2.47,11.19,5.61,0xd4d9ca,0xb4bbaa)
  tent.block(0,0,2.4,2.73,11.57,6.18,0xe1e8dd,0xb1b5aa)
  for(const s of [-1,1]){
    tent.plane(s===1?0xe0e8db:0x909b95,
      [-5.76,2.71,s*3.16],[5.76,2.71,s*3.16],[5.76,4.08,0],[-5.76,4.08,0])
    tent.triangle(0xcedbd4,[s*5.76,2.71,3.16],[s*5.76,2.71,-3.16],[s*5.76,4.08,0])
  }
  // The low club building appears through the gap behind the pale trunks.
  homes.cottage(22.12,91.6,-.18,{width:8.7,depth:12.3,eave:2.91,style:'slate'})
  homes.finish()
  finish()
}
