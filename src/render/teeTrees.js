import * as T from 'three'
import { random } from '../game/course.js'
import { canopy } from './trees.js'

// Type, position across and down the hole, height and width.
export const teeStand=[
  ['pine',-16.76,29.94,8.46,8.73,.116],
  ['pine',9.22,23.41,9.69,6.21,.529],
  ['sycamore',6.88,36.42,8.09,5.81],['sycamore',10.99,39.93,7.25,6.3],
  ['sycamore',7.27,44.37,8.42,6.89],['sycamore',8.39,56.36,9.26,7.17],
  ['oak',-18.31,41.07,5.35,7.86,.35],['oak',-17.17,52.71,5.84,7.4,.28],
  ['oak',-15.09,61.21,4.41,5.88,.29],['oak',12.52,23.6,4.21,5.88,.71]
]

export function teeTrees(scene,c){
  const pos=(x,d)=>new T.Vector3(x,c.height(x,-d),-d)
  const stand=canopy(),rng=random(105631)
  stand.oak(pos(7,7.8),8.1,9.4)
  for(const [type,x,d,h,w] of teeStand)stand[type](pos(x,d),h,w)
  // Sunlit privet closely follows the outside of the cart kerb.
  for(let d=7.77;d<30;d+=.52){
    const x=c.path(d)+c.pathRadius(d)+1.24+rng()*.42
    const base=pos(x,d)
    base.y+=.48+rng()*.2
    stand.spray(base,.814,.56+.2*rng())
  }
  stand.finish(scene)
}
