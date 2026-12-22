import { random } from '../game/course.js'
import { raise } from './house.js'

// Terraces around the eleventh. Keep the houses in course space so that
// the pan, scout, approach and reverse putt see the same rooflines.
export function villa(scene,c){
  const rng=random(92341)
  const wall=0xd1ccbd,clay=0xb36b46,wood=0x402f26,stone=0xbeb7a3
  const house=(x,y,z,yaw,build,scale)=>raise(scene,[x,y,z],yaw,build,{scale,rng,tint:c.number===1&&[.26,.32,.36]})
  if(c.number===1){
    // Low, terracotta-roofed homes set into the bank left of the dogleg.
    for(const [x,d,yaw,width] of [[-19,301,-.22,21],[-3,306,.31,15],[9,315,.42,16]]){
      house(x,c.height(x,-d),-d,yaw,({block,pane,roof,shrubs})=>{
        block(wall,0,1.1,0,width,5.2,7.44)
        roof(0,3.86,0,width+1.42,8.86,1.19)
        for(let k=1.74;k<width-1;k+=2.39)pane(k-width/2,1.84,3.74,1.2,2.18)
        block(wall,width*.24,2.93,.65,1.37,5.71,1.51)
        block(clay,width*.24,5.78,.65,1.55,.16,1.66)
        block(wall,-width*.37,.76,3.01,4.92,4.18,5.42)
        roof(-width*.37,2.93,3.01,5.82,6.25,1.01)
        pane(-width*.37,1.46,5.76,2.23,1.94,3)
        shrubs(.2,7.5,width*.7)
      })
    }
    return
  }
  house(c.turn+38.15,c.rise+.35,-c.length+10.28,-1.58,({block,roof,pane,shrubs})=>{
    block(wall,0,2.35,0,30,7.7,8.3)
    block(wall,-10,3.34,-.91,9.38,7.11,9)
    roof(-10,6.93,-.91,10.71,10,1.62)
    roof(5,6.21,-.41,22.99,10.24,1.54)
    block(wall,-6.51,5.56,2.8,1.81,8.16,1.59)
    block(wood,-6.51,9.61,2.8,2.08,.28,1.83)
    block(wall,-6.51,10.15,2.8,1.99,.93,1.75)
    roof(-6.51,10.61,2.8,2.15,1.93,.48)
    for(const x of [-13.29,-11.02,-9.32,-7.65,4.97,6.4,8.2,12.19,14.01]){
      pane(x,4.81,4.16,.88,1.25)
      pane(x,1.78,4.16,.98,1.87)
    }
    // Recessed central entrance and its two-storey glazed bay.
    block(wall,-1.25,3.06,4.57,8.43,6.18,4.66)
    roof(-1.25,6.27,4.57,10.04,8.47,1.43)
    block(wood,-1.25,2.8,6.93,6.03,5.55,.24)
    pane(-1.25,1.48,7.06,3.83,2.48,6)
    pane(-1.25,4.16,7.06,2.87,1.98,5)
    for(const x of [-4.48,1.98]){
      block(wall,x,2.89,7.21,.94,6,.86)
      for(const y of [.38,5.61])block(stone,x,y,7.21,1.32,.46,1.22)
    }
    for(const x of [8.55,12.67,15.47])block(wall,x,1.95,7.71,.49,3.97,.5)
    roof(12.06,4.12,5.46,8.74,6.24,1.28)
    roof(-11.47,2.68,5.16,7.83,3.03,.81)
    block(stone,0,-.22,6.7,32.3,.56,9.7)
    for(let j=0;j<5;j++)block(stone,-1.25,-.18-.142*j,11.55+.36*j,5.1,.23,.47)
    shrubs(-9.83,10.23,9.3)
    shrubs(-4.68,12.68,4.22)
    shrubs(5.36,11.96,9.62)
    shrubs(12.12,9.51,5.48)
    block(wall,8.35,-.38,15.97,13.32,1.24,.46)
    block(wall,15.04,-.38,12.18,.45,1.24,8)
  },[.956,.87,1])
  for(const [x,d,yaw] of [[-9,41,-.32],[7,38,.23],[26,38,-.19],[38,28,-.71]]){
    house(c.turn+x,c.height(c.turn+x,-c.length-d),-c.length-d,yaw,({block,roof,pane})=>{
      block(wall,0,1,0,16,4.59,7)
      roof(0,3.38,0,17.63,8.78,1.29)
      for(let j=-7;j<7;j+=2.36)pane(j,1.68,3.55,1.48,1.82)
      block(wall,4.7,3.5,.82,1.22,3,1)
    })
  }
}
