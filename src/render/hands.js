import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel} from './needlework.js'

const V=(...a)=>new T.Vector3(...a)
const {sin,cos,PI}=Math
const up=V(0,1,0)
const fade=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
const curve=x=>Math.sign(x)*Math.abs(x)**.79

// These small patterns use millimetres. The palm is broad through the
// knuckles and rounded at the wrist. The centre of the grip stays hollow.
function pad(x,y,z,rx,ry,rz){
  return panel(22,14,(u,v)=>{
    const a=2*PI*u,b=(v-.5)*PI
    const width=curve(cos(b))
    const depth=curve(cos(a))
    const tone=.93+.07*width
    return [.001*(x+rx*width*curve(sin(a))),.001*(y+ry*curve(sin(b))),
      .001*(z+rz*width*depth),tone]
  })
}

// Sweep a taper around each joint chain. Use transported frames so the
// pads and flexion creases follow the bend around the handle.
function digit(knots,radius){
  const path=new T.CatmullRomCurve3(knots.map(p=>V(...p)))
  const count=22,points=path.getSpacedPoints(count)
  // A common frame for all curl poses prevents a fingertip rotating
  // inside out while releasing the grip.
  const normals=[],binormals=[]
  for(let j=0;j<=count;j++){
    const tangent=path.getTangentAt(j/count)
    const seed=normals.at(-1)??up
    const binormal=V().crossVectors(tangent,seed).normalize()
    normals.push(V().crossVectors(binormal,tangent))
    binormals.push(binormal)
  }
  return panel(10,count,(u,v)=>{
    const i=Math.round(v*count),a=u*2*PI
    const knuckle=cos(6.1*PI*v-.47)
    const tip=Math.max(0,(v-.86)/.14)
    const r=radius*(1.06-.27*v+.041*knuckle)*Math.sqrt(Math.max(0,1-tip*tip))
    const p=points[i].clone().addScaledVector(normals[i],r*cos(a))
      .addScaledVector(binormals[i],r*sin(a)).multiplyScalar(.001)
    const flex=1-.12*fade(knuckle,.58,1)*fade(v,.13,.3)
    return [p.x,p.y,p.z,flex*(.86+.14*fade(v,.02,.21))]
  })
}

function grip(side,stage=0){
  const finger=p=>[p[0],p[1]*side,p[2]*side]
  const palm=[
    [24,-2,0,17,40,30],[20,-2,0,18,40,35],[10,-1,-2,18,39,43],[0,0,-3,19,39,51]
  ][stage]
  const thumb=[
    [21,5,15,17,29,18],[14,7,15,17,28,23],[1,11,16,16,25,29],[-8,14,16,16,24,32]
  ][stage]
  const parts=[palm,thumb].map(([x,y,z,...size])=>pad(...finger([x,y,z]),...size))
  for(let i=0;i<4;i++){
    const y=-29+i*19,length=[.81,.99,1.04,.96][i]
    const span=length*77
    // A partly released finger swings out from the knuckle before it
    // straightens. Preserve the length through the two middle poses.
    const path=[
      [[22,y,-9],[15,y,-19],[1,y,-23],[-16,y+1,-15],
        [-21,y+2,-1],[-17,y+3,11*length],[-10,y+4,18*length]],
      [[20,y,-13],[13,y,-27],[-1,y,-34],[-18,y+1,-31],
        [-32,y+2,-21],[-36,y+3,-6],[-30,y+4,8*length]],
      [[12,y,-20],[10,y,-37],[-3,y*1.05,-52],[-23,y*1.09,-61],
        [-41,y*1.1,-58],[-54,y*1.11,-46],[-60,y*1.11,-36]],
      [[0,y,-24],[2,y*1.07,-42],[-2,y*1.17,-38-span*.51],
        [-12,y*1.23,-37-span*.78],[-27,y*1.25,-36-span]]
    ][stage]
    parts.push(digit(path.map(finger),i?10.2-stage*.18:9.1-stage*.16))
  }
  const path=[
    [[27,-10,16],[21,4,25],[10,20,29],[-2,33,24],[-11,39,15]],
    [[21,-7,16],[12,11,26],[-1,28,27],[-13,38,19],[-21,43,5]],
    [[12,0,19],[3,21,19],[-12,39,12],[-25,45,-4],[-35,42,-21]],
    [[-4,20,21],[-17,39,-1],[-31,44,-27],[-39,34,-48]]
  ][stage]
  parts.push(digit(path.map(finger),12.8-stage*.25))
  return mergeGeometries(parts)
}

// The bare left hand cradles the retrieved ball between thumb and middle
// finger, with the index finger extended towards the gallery.
function carryBall(){
  return mergeGeometries([
    pad(2,-10,0,35,37,22),
    digit([[24,0,6],[32,27,8],[31,56,22],[19,73,41],[7,76,50]],10),
    digit([[10,2,6],[20,18,21],[18,32,42],[5,28,57],[-9,15,59]],10.5),
    digit([[-7,-4,4],[-6,8,29],[-10,10,49],[-18,-2,55],[-23,-13,50]],9.9),
    digit([[-24,-10,4],[-25,-1,20],[-26,-1,38],[-28,-13,45],[-27,-24,39]],8.5),
    digit([[-16,0,-5],[-33,10,2],[-39,25,13],[-34,43,26],[-22,48,37]],12.1)
  ])
}

function closure(){
  return panel(20,16,(u,v)=>{
    const y=v*39-22,z=(u-.5)*36
    const x=43-4*((y+2)/20)**2-4*(z/18)**2
    const seam=u<.06||u>.94||v<.08||v>.92
    const stitch=Math.abs(z)<6&&Math.abs(y+4)<6&&sin(z*1.12+y*.24)>.31
    return [x*.001,y*.001,z*.001,stitch?.13:seam?.65:.95]
  },true)
}

function wrist(glove){
  return panel(20,24,(u,v)=>{
    const a=u*2*PI
    const r=.025+.004*fade(v,.49,.84)-.01*(1-fade(v,0,.22))-.012*fade(v,.81,1)
    const seam=glove?1-.25*(Math.abs(v-.33)<.026)-.08*(v<.34):1
    const cuff=glove?.004*fade(v,.13,.24)*(1-fade(v,.32,.47)):0
    const width=r+cuff+.0008*cos(a*3+.54)*sin(v*PI)
    return [width*sin(a),v-.5,width*cos(a)*.926,seam]
  })
}

export function handMaterial(caddie=false,glove=false){
  return new T.MeshStandardMaterial({
    color:glove?0xd1d1ce:caddie?0x9e8879:0x895639,
    roughness:glove?.71:.61,vertexColors:true,side:T.DoubleSide
  })
}

// None of the grip pieces change the arm target, hand bone or club axis.
// The glove is worn on the lead hand until the putter comes out.
export class Hand {
  constructor(root,bone,side,caddie,skin,glove){
    this.left=side===1
    this.bone=bone
    this.closed=new T.Group()
    bone.add(this.closed)
    const wrapped=grip(side)
    if(!caddie){
      const stages=[1,2,3].map(i=>grip(side,i))
      wrapped.morphAttributes.position=stages.map(g=>g.attributes.position)
      wrapped.morphAttributes.normal=stages.map(g=>g.attributes.normal)
    }
    this.palm=mesh(this.closed,wrapped,skin)
    this.wrist=new T.Group()
    root.add(this.wrist)
    this.bareWrist=mesh(this.wrist,wrist(false),skin)
    if(caddie)return
    if(side===1){
      this.glove=mesh(this.closed,wrapped,glove)
      mesh(this.glove,closure(),glove)
      this.band=mesh(this.wrist,wrist(true),glove)
      this.carry=mesh(bone,carryBall(),skin)
    }
  }

  fit(elbow,end,club,putter,pose){
    const {position:palm,quaternion}=this.bone
    const bare=putter||!this.glove
    if(this.glove){
      this.glove.visible=this.band.visible=!bare
      this.palm.visible=this.bareWrist.visible=bare
      this.carry.visible=!!(pose.retrieved&&pose.ballHand==='handL')
    }
    this.closed.visible=!this.carry?.visible
    const flex=this.palm.morphTargetInfluences
    // Wedge poses provide a continuous release as well as a boolean
    // relaxed flag. Use the former to avoid popping open mid-swing.
    const release=pose.relaxed!==undefined&&pose.release?pose.release:pose.relaxed?1:0
    const amount=this.left?pose.leftRelaxAmount??0:pose.relaxAmount??release
    const open=flex?T.MathUtils.clamp(amount,0,1):0
    if(flex)for(let i=0;i<3;i++){
      flex[i]=Math.max(0,1-Math.abs(3*open-i-1))
      if(this.glove)this.glove.morphTargetInfluences[i]=flex[i]
    }
    // Move the palm around the existing shaft. Hands that have let go of
    // the club keep the location authored by the pose.
    const inverse=quaternion.clone().invert()
    const socket=club.position.clone().sub(palm).applyQuaternion(inverse)
    socket.y=0
    socket.multiplyScalar(1-fade(socket.length(),.018,.045))
    this.closed.position.copy(socket).multiplyScalar(1-open)
    const forearm=end.clone().sub(palm).applyQuaternion(inverse).sub(socket)
    // The trailing hand rolls past the back of the shaft during release.
    // Unwrap that turn so opening the hand never reverses it at 180°.
    const roll=this.left?0:fade(open,.05,.95)
    let yaw=Math.atan2(-forearm.z,forearm.x)
    if(yaw<0&&pose.release&&pose.relaxed!==undefined)yaw+=2*PI
    this.closed.rotation.set(0,yaw*(1-roll),roll*.5*PI,'YXZ')
    const start=end.clone().addScaledVector(end.clone().sub(elbow).normalize(),-.025)
    const target=palm.clone()
    if(this.closed.visible){
      target.add(V(.019*(1-open),0,0).applyQuaternion(this.closed.quaternion).add(this.closed.position).applyQuaternion(quaternion))
    }
    const axis=target.clone().sub(start)
    this.wrist.position.lerpVectors(start,target,.5)
    this.wrist.scale.y=axis.length()
    this.wrist.quaternion.setFromUnitVectors(up,axis.normalize())
  }
}
