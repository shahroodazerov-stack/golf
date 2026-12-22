import { headland as distantLand } from './stone.js'
import * as T from 'three'
import {box,mesh} from './common.js'
import {random} from '../game/course.js'

// Position along the tee is positive down the hole. The final value
// in each tuple turns the printed faces towards the player.
export const markerPairs=[
  [-1.76,.01,-.57],[1.698,.163,.59],
  [-1.85,5.05,-.58],[1.34,5.23,.49],
  [-2.01,9.1,-.49],[1.127,9.15,.49]
]

export function teeRope(){
  const rng=random(191818)
  const fans=[]
  for(let row=0;row<3;row++){
    for(let i=0;i<102;i++){
      const d=2.8+i*.74+.12*rng()+row*.19
      const x=15.89+row*.746+.28*rng()+.36*Math.sin(.23*d)-.049*d
      if(rng()>.08+.25*row)fans.push({x,d,yaw:-.49-.39*rng()})
    }
  }
  return fans
}

const cream=0xe7e6db,roof=0xafa28c,shadow=0x574e46,glass=0x445455

function gable(parent,x,y,z,width,depth,h,rise){
  const group=new T.Group()
  group.position.set(x,y,z)
  const pitch=Math.atan2(rise,depth*.5)
  box(group,cream,0,.5*h-.84,0,width,h+1.68,depth)
  for(const side of [-1,1]){
    const plane=box(group,roof,0,h+.5*rise,side*depth*.25,width+.71,.18,Math.hypot(rise,depth*.5)+.73)
    plane.rotation.x=side*pitch
    box(group,shadow,0,h-.091,side*(depth*.5+.28),width+.79,.186,.16)
    for(let j=0;j<12;j++){
      const strip=depth*(1.-j/12)
      box(group,cream,side*width*.5,h+j*rise/12,0,.18,rise/12+.01,strip)
    }
    for(const end of [-1,1]){
      const rafter=box(group,shadow,end*(width*.5+.4),h+rise*.5,side*depth*.25,.15,.21,Math.hypot(rise,depth*.5)+.72)
      rafter.rotation.x=pitch*side
    }
  }
  parent.add(group)
  return group
}

// The service buildings are seen over the front bank during the pan.
// All coordinates are in the same course space as the green.
export function clubhouse(parent){
  const lodge=new T.Group()
  lodge.rotation.y=2.263
  lodge.position.set(-46.19,3.45,-51.71)
  parent.add(lodge)
  const front=gable(lodge,0,0,0,26.63,11.7,4.68,2.74)
  const wing=gable(lodge,-10.6,.08,-6.36,11.36,7.8,3.6,1.7)
  box(wing,glass,0,2.19,-4.02,8.89,1.96,.22)
  for(const u of [-10.27,4.47])box(front,cream,u,5.38,1.26,1.78,u<0?5.89:2.77,1.54)
  for(let i=-6;i<=6;i++){
    const wide=i===1?1.36:1.78
    box(front,glass,1.94*i,1.79,5.90,wide,2.56,.19)
    box(front,cream,1.94*i,2.37,6.03,wide,.114,.13)
  }
  box(front,shadow,1.94,1.81,6.19,1.62,3.37,.42)
  for(const side of [-1,1])for(let j=-2;j<=2;j++){
    box(front,glass,13.32*side,1.96,1.77*j,.19,1.75,1.53)
    box(front,cream,13.44*side,2.27,1.77*j,.12,.12,1.54)
  }
  const rail=new T.Group()
  parent.add(rail)
  rail.position.y=.729
  box(rail,0x555640,-54.4,-7.51,-118.12,58.1,10.81,2.4)
  box(rail,0x968877,-54.4,-1.91,-119.24,58.5,.36,2.94)
  for(let i=0;i<=46;i++){
    const x=-26.4-i*1.24
    box(rail,0xaaa891,x,-1.51,-120.36,.124,1.26,.124)
    if(i%3===0){
      box(rail,0xb6a994,x,-7.57,-120.32,.25,11.81,.24)
      const brace=box(rail,0x82735a,x-.56,-2.61,-120.38,.17,1.88,.18)
      brace.rotation.z=-.81
    }
  }
  for(const h of [-.89,-1.35])box(rail,0xc6c1af,-54.4,h,-120.36,58.17,.102,.111)
  box(rail,0x475454,-54.31,.471,-120.19,.19,4.64,.19)
  box(rail,0xc1c6b9,-54.31,2.74,-120.19,2.62,.18,.39)
  const rng=random(171819)
  for(let i=0;i<10;i++){
    const x=-114-9.73*rng(),d=84+i*9.73+2.15*rng()
    const cottage=gable(parent,x,4.29+rng(),-d,4.72+rng()*2.52,6.94,2.19+rng(),.99)
    for(const item of cottage.children)item.material.color.multiplyScalar(.41)
    cottage.rotation.y=1.41+rng()*.84
    for(const s of [-1,1])box(cottage,glass,s*1.93,1.41,3.611,1.73,1.17,.12)
  }
}

export function headland(scene,c,forest){
  const rng=random(81143)
  // Roll the coastline up to the distant row of roofs, beyond the
  // playable shore. Break the contour with several depths of foliage.
  const bank=new T.PlaneGeometry(155,246,42,72)
  bank.rotateX(-Math.PI*.5)
  const pos=bank.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)-153.5,d=119-pos.getZ(i)
    const distance=-x-83-2.41*Math.sin(.09*d)-6.15*Math.sin(.069*d)
    const y=-10.79+9.64*T.MathUtils.smoothstep(distance,-5.91,4.34)
      +(6.78+.58*Math.sin(.19*d)+rng()*.94)*T.MathUtils.smoothstep(distance,1.2,32.7)
    pos.setXYZ(i,x,y,-d)
  }
  bank.computeVertexNormals()
  mesh(scene,bank,distantLand(c.sea,{wooded:.35}),0,0,0,false).receiveShadow=true
  // Keep the full crown beyond the camera in the back row of seats.
  for(let i=0;i<306;i++){
    const a=-.812+.0094*i,range=203+18*rng()
    const x=4-Math.sin(a)*range,d=c.length+6-Math.cos(a)*range
    const y=x< -94?3.81:Math.min(0,c.height(x,-d))-.44
    const h=.137*range-y-2.41+2.11*rng()-.72*Math.cos(10*a)-1.04*Math.sin(4*a)-4.42*T.MathUtils.smoothstep(a,.23,1.46)
    forest.push({x,d,y,h,w:h*(.63+.44*rng()),type:i%3,light:.77})
  }
  for(let i=0;i<166;i++){
    const d=15+1.16*i,x=-93-11*rng(),h=3.65+4.45*rng()
    forest.push({x,d,y:-.32,h,w:h*(1.09+.81*rng()),type:i%3,light:1.38})
  }
  for(let i=0;i<62;i++){
    const x=-28-i*.565,d=38+2.76*rng(),h=3.21+4.61*rng()
    forest.push({x,d,y:c.height(x,-d)-.16,h,w:h*(.82+.36*rng()),type:i%3,light:.791})
  }
}
