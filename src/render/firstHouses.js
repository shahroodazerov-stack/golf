import { teeHouses } from './teeHouses.js'
import { facadeBatch } from './facades.js'
import { greenPoint } from './woodland.js'

// Slate roofs sit above the shaded hedge. The houses on the
// adjacent hole are in direct sun. Batch all walls, windows and roof
// planes into one opaque draw, including the faces seen in a reverse view.
export function firstHouses(scene,c) {
  const {building,finish}=facadeBatch(scene,c)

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

  function house(u,v,turn,w,d,h,lit=false){
    const {triangle,plane,block}=building(...greenPoint(c,u,v),.566+turn)
    const wall=lit?0xe4e0d2:0x4d5654
    const side=lit?0xa39f90:0x252f2a
    const roof=lit?0xc9c0b6:0x272f3d
    const hip=lit?0xe8d9c6:0x182330
    function wing(x,z,width,depth,top){
      block(x,z,-2.7,top,width,depth,wall,side)
      const l=x-width/2-.47,r=x+width/2+.47,f=z+depth/2+.43,b=z-depth/2-.43
      const a=[l,top,f],p=[r,top,f],q=[r,top,b],s=[l,top,b]
      const peak=top+.208*depth
      const t=[l+depth*.36,peak,z],u=[r-depth*.36,peak,z]
      plane(roof,a,p,u,t)
      plane(hip,s,q,u,t)
      triangle(hip,a,t,s)
      triangle(roof,p,q,u)
      block(x,z,top-.19,top,width+.86,depth+.81,0x2c2924,0x252120)
      for(let dx=-width*.5+1.65;dx<width*.5-1;dx+=2.49){
        block(x+dx,f-.42,top-2.58,top-.53,1.42,.1,0x192022,0x313730)
        block(x+dx,f-.32,top-2.63,top-2.52,1.69,.19,wall,wall)
      }
    }
    wing(0,0,w,d,h)
    wing(.24*w,.37*d,w*.41,.83*d,h-.9)
    block(-.21*w,.12*d,h,h+3.07,1.12,1.32,wall,side)
    block(-.21*w,.12*d,h+2.95,h+3.21,1.29,1.52,0x525355,0x3c4041)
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
  // Looking towards the tee, the roof of the villa is broken by a
  // projecting two-storey return. The low stone plinth steps down the bank.
  function villa(x,d,yaw,w,depth,eave,loft=false,bright=false){
    const {block,plane,triangle}=building(x,d,yaw)
    const plaster=bright?0xdaddd5:0x6d7069
    const side=bright?0x9d9c95:0x434949
    const window=0x24323a,glass=loft?0x536372:0x424f55
    const shade=loft?0x453d32:0x414748
    const slate=loft?0x635346:0x455059
    function roof(x,z,w,d,y){
      const l=x-.5*w-.31,r=x+.5*w+.31,f=z+.5*d+.42,b=z-.5*d-.42
      const top=y+d*.181
      const a=[l,y,f],p=[r,y,f],q=[r,y,b],s=[l,y,b]
      const m=[l+w*.26,top,z],n=[r-w*.26,top,z]
      plane(slate,a,p,n,m)
      triangle(0x8c8171,a,m,s)
      triangle(shade,p,q,n)
      plane(shade,s,m,n,q)
      block(x,z,y-.15,y,r-l,f-b,shade,shade)
      block(x,z,y-.19,y-.14,r-l+.01,f-b+.01,plaster,side)
    }
    block(0,0,-1.84,eave,w,depth,plaster,side)
    block(0,depth*.5,-1.86,.19,w+.26,.49,0x51483a,shade)
    roof(0,0,w,depth,eave)
    const front=.5*depth
    for(let a=-.5*w+1.22;a<.5*w-1.1;a+=2.63){
      block(a,front,.55,eave-.58,1.97,.18,window,window)
      block(a,front+.095,.63,eave-.66,1.72,.04,glass,window)
      block(a,front+.13,.61,eave-.63,.069,.046,window,window)
      block(a,front+.13,.45,.57,2.14,.26,plaster,side)
    }
    if(loft){
      const x=.086*w,upper=eave+1.58
      block(x,front-.48,-1.08,upper,2.92,2.81,plaster,side)
      block(x+.32,front+.97,0,2.12,1.09,.21,0x382b24,shade)
      for(let k of [-1,1]){
        const u=x+k*.63
        block(u,front+.95,upper-1.61,upper-.37,.87,.13,window,window)
        block(u,front+1.019,upper-1.48,upper-.46,.69,.046,glass,window)
      }
      roof(x,front-.48,3.02,3,upper)
      block(w*.42,front+.19,0,eave-.23,.19,.21,side,shade)
    }
  }
  villa(19.41,295.03,-1.738,13.47,5.02,2.18,true)
  villa(-21.15,110.8,-2.84,9.13,6.51,4.01,false,true)
  villa(-23.88,149.4,-2.87,12.32,7.34,4.59)
  villa(-32.74,155.04,-2.89,11.9,6.31,3.86)
  villa(-26.7,176.17,-2.58,13.56,6.1,3.51,false,true)
  villa(32.77,198.66,-2.95,9.04,5.68,2.58,false,true)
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
  teeHouses(building)
  finish()
}
