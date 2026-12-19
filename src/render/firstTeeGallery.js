import { BoxGeometry } from 'three'
import { random } from '../game/course.js'
import { smooth } from '../game/physics.js'

// The shaded group behind the wall and the few on the inside of the
// cart path establish the scale of the tee as the camera cranes up.
const rail=[
  [-11.73,17.41,.89,0x2c3040],
  [-11.91,18.46,.91,0x3f4557],
  [-11.82,19.35,.95,0x272639],
  [-12.53,20.46,.87,0x69c6d3,0x262c41],
  [-12.19,21.46,.95,0x202533],
  [-12.54,22.41,.93,0x384054],
  [-12.29,23.32,.89,0x464759],
  [-12.86,24.32,.98,0xb82930,0x637183],
  [-12.97,25.52,.96,0xd980a2,0xb1a68e],
  [-13.29,26.41,.94,0x182739],
  [-13.19,27.22,.90,0x292438],
  [-13.33,28.32,.93,0x596479],
  [-13.38,29.22,.94,0x1b252d,0xc0aa86],
  [-13.37,30.29,.91,0xa5a7ae],
  [-13.34,31.15,.93,0x303345,0xdce6eb],
  [-13.46,32.31,.88,0xc0424c],
  [-13.37,33.31,.95,0x383a4a],
  [-13.16,34.08,.97,0x152b4a],
  [5.98,37.42,.96,0x182448,0x475265],
  [6.76,37.63,.89,0x191f3c],
  [6.57,38.58,.91,0xf6e5a0,0x202026],
  [5.85,38.49,.91,0x25253b,0xced3de],
  [5.90,39.48,.93,0x162841],
  [6.71,39.82,.96,0x21273d],
  [5.85,40.33,.92,0x344366],
  [6.66,41.28,.89,0x9298a9],
  [5.84,41.33,.94,0x242945]
]

export function teeSpectators(c){
  const rng=random(404811)
  const fans=[]
  function place(x,d,style){
    const turn=smooth(35,74,d)
    const yaw=Math.atan2(-x,d)*(1-turn)-Math.sign(x)*turn*1.29
    const exposure=x<0?.53+.34*smooth(31,55,d):.84+.16*turn
    fans.push({x,d,yaw,exposure,style})
  }
  for(const [x,d,height,shirt,trousers] of rail){
    place(x,d,{height,shirt,trousers})
    if(x<0 && rng()<.65)place(x-.86-rng()*.36,d+.38)
  }
  // Taper the left queue into the aisle beside the terrace. On the
  // right the line bends out to meet the path beyond the first trees.
  for(let d=35.14;d<126;d+=.77+rng()*.29){
    if(rng()<.17)continue
    const x=-13.29+4.74*smooth(39,54,d)-23.16*smooth(66,113,d)+rng()*.35
    place(x,d)
    if(d<51&&rng()<.46)place(x-.82,d+.26)
  }
  for(let d=42.43;d<125.6;d+=.82+rng()*.4){
    if(rng()<.19)continue
    const curve=smooth(60,98,d)
    place(5.98*(1-curve)+(c.path(d)-2.47)*curve+rng()*.29,d)
  }
  return fans
}

// The cap of the retaining wall climbs slightly as it recedes. The
// near end runs into the grass and the far end overlooks the queue.
export function retainingWall(){
  const geometry=new BoxGeometry(.19,1.7,5.08)
  const pos=geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    const d=8.86-pos.getZ(i)
    pos.setXYZ(i,-7.135-.02456*(d-8.55)+pos.getX(i),
      -.86+.0221*(d-8.55)+pos.getY(i),-d)
  }
  geometry.computeVertexNormals()
  return geometry
}
