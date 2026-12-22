import * as T from 'three'
import {smooth} from '../game/physics.js'

// Loose cloth in motion. The recordings in drape.js hold the folds of every
// pose, but not the cloth that is late for a turn, flies out past it, swings
// back and stirs in the wind. Each loose part of the clothes is a small mass
// on a spring here. It is dragged along by the bone under it, pushed by the
// air it meets and stopped by the body. It needs time that runs forward, so
// the wound-back film does without it.
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const X=V(1),Y=V(0,1),Z=V(0,0,1)

// Where the parts are in the bind pose. A patch leaves the body one way. A
// tube, a cuff or a trouser leg, can press on the limb at any side.
function parts(rig){
  const pivot=name=>V().fromArray(rig.pivots[rig.names.indexOf(name)])
  const trunk=p=>smooth(1.43,1.28,p.y)*smooth(1.065,1.15,p.y)*smooth(.235,.19,Math.abs(p.x))
  const patch=(at,out)=>({bone:'torso',at,ways:[out],mask:trunk,beat:2.3,damp:.2,most:.03})
  const list=[patch(V(0,1.21,.15),Z.clone()),patch(V(0,1.23,-.1),Z.clone().negate()),
    patch(V(.16,1.21,.02),X.clone()),patch(V(-.16,1.21,.02),X.clone().negate())]
  for(const side of ['L','R']){
    const from=pivot('upper'+side),axis=pivot('lower'+side).sub(from).normalize()
    const across=V().crossVectors(axis,Z).normalize(),front=V().crossVectors(across,axis).normalize()
    list.push({bone:'upper'+side,at:from.clone().addScaledVector(axis,.17),
      ways:[across,across.clone().negate(),front,front.clone().negate()],
      mask:p=>{
        const out=p.clone().sub(from),depth=out.dot(axis)
        return smooth(.06,.2,depth)*(out.addScaledVector(axis,-depth).length()<.095?1:0)
      },beat:3.8,damp:.22,most:.011})
  }
  return {polo:list,pants:['L','R'].map(side=>{
    const knee=pivot('shin'+side),foot=pivot('foot'+side),sign=Math.sign(knee.x)
    return {bone:'shin'+side,at:knee.clone().lerp(foot,.68),ways:[X.clone(),X.clone().negate(),Z.clone(),Z.clone().negate()],
      mask:p=>p.x*sign>0?smooth(.6,.2,p.y):0,beat:2.9,damp:.2,most:.016}
  })}
}
// The trunk of the shirt also turns late about the waist.
const twist={bone:'torso',mask:p=>smooth(1.4,1.26,p.y)*smooth(1.065,1.15,p.y)*smooth(.235,.19,Math.abs(p.x)),most:.017}

// Normals that meet across the seams of the mesh.
function facing(points,index,ids,count){
  const sum=new Float32Array(3*count),a=V(),b=V(),c=V()
  for(let i=0;i<index.length;i+=3){
    const [p,q,r]=[index[i],index[i+1],index[i+2]]
    a.fromArray(points,3*p);b.fromArray(points,3*q).sub(a);c.fromArray(points,3*r).sub(a);b.cross(c)
    for(const k of [p,q,r]){const j=3*ids[k];sum[j]+=b.x;sum[j+1]+=b.y;sum[j+2]+=b.z}
  }
  return i=>a.fromArray(sum,3*ids[i]).normalize()
}

// One shape per way that a part can go, for a metre of travel.
export function swayShapes(geometry,rig){
  const layout=parts(rig)
  for(const [name,list] of Object.entries(layout)){
    const geo=geometry[name]
    if(!geo)continue
    const {position,normal}=geo.attributes,count=position.count,index=geo.index.array
    const seen=new Map(),ids=new Int32Array(count),p=V(),n=V()
    for(let i=0;i<count;i++){
      const key=[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*2e4)).join()
      if(!seen.has(key))seen.set(key,seen.size)
      ids[i]=seen.get(key)
    }
    const plain=facing(position.array,index,ids,seen.size)
    geo.morphTargetsRelative=true
    const {position:moves=[],normal:turns=[]}=geo.morphAttributes
    const first=moves.length
    const add=(shift,most)=>{
      const move=new Float32Array(3*count),bent=position.array.slice(),turn=new Float32Array(3*count)
      for(let i=0;i<count;i++){
        shift(p.fromBufferAttribute(position,i),n.fromBufferAttribute(normal,i)).toArray(move,3*i)
        for(let k=0;k<3;k++)bent[3*i+k]+=most*move[3*i+k]
      }
      const now=facing(bent,index,ids,seen.size)
      for(let i=0;i<count;i++){
        const [x,y,z]=now(i).toArray(),was=plain(i)
        turn.set([(x-was.x)/most,(y-was.y)/most,(z-was.z)/most],3*i)
      }
      moves.push(new T.BufferAttribute(move,3))
      turns.push(new T.BufferAttribute(turn,3))
    }
    const out=V()
    for(const part of list)for(const way of part.ways)
      add((p,n)=>out.copy(way).multiplyScalar(part.mask(p)*Math.max(0,n.dot(way))**1.4),part.most)
    if(name==='polo')add(p=>{
      const z=p.z-.024,r=Math.hypot(p.x,z)||1
      return out.set(z/r,0,-p.x/r).multiplyScalar(twist.mask(p))
    },twist.most)
    geo.morphAttributes.position=moves
    geo.morphAttributes.normal=turns
    geo.userData.sway={first,list}
  }
}

const STEP=1/240,air=V(),push=V(),at=V(),turn=new T.Quaternion()
// How the push of the air varies, different for every part and never even.
const stir=(t,i)=>1+.55*Math.sin(21*t+2.3*i)*Math.sin(5.3*t+1.7*i)+.3*Math.sin(37*t+4.1*i)

export class Sway{
  constructor(golfer,meshes){
    this.golfer=golfer
    this.parts=[]
    this.garments=[]
    for(const mesh of meshes){
      const {sway}=mesh.geometry.userData
      if(!sway)continue
      let slot=sway.first
      const own=sway.list.map(part=>{
        const one={...part,slot,goal:V(),last:V(),place:V(),speed:V(),off:V()}
        slot+=part.ways.length
        return one
      })
      this.parts.push(...own)
      this.garments.push({shape:mesh.morphTargetInfluences,own,late:mesh.morphTargetInfluences.length>slot?slot:null})
    }
  }

  // Where a part would be if it were sewn to the bone, in the world.
  anchor(part,out){
    const {root,bones,bind}=this.golfer,bone=bones[part.bone]
    out.copy(part.at).sub(bind[part.bone]).applyQuaternion(bone.quaternion).add(bone.position)
    return out.multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
  }

  rest(){
    this.time=null
    for(const {shape,own,late} of this.garments){
      for(const {slot,ways} of own)for(let i=0;i<ways.length;i++)shape[slot+i]=0
      if(late!==null)shape[late]=0
    }
  }

  // time is the clock of the round, wind(point,time,out) the air in m/s.
  update(time,wind=null){
    const {root,bones}=this.golfer,passed=time-this.time
    for(const part of this.parts)this.anchor(part,part.goal)
    const jump=this.time==null||passed<0||passed>.3||this.parts.some(p=>p.goal.distanceTo(p.last)>.12+9*passed)
    const steps=jump?1:Math.ceil(passed/STEP),dt=jump?STEP:passed/Math.max(1,steps)
    this.parts.forEach((part,i)=>{
      const {goal,last,place,speed,beat,damp,most}=part,k=(TAU*beat)**2,c=2*damp*TAU*beat
      wind?wind(goal,time,air):air.set(0,0,0)
      if(jump){
        // Start where the wind would hold it.
        push.copy(air).multiplyScalar(DRAG*air.length()/k)
        place.copy(goal).add(push)
        speed.set(0,0,0)
        last.copy(goal)
      }else if(passed>0){
        const vx=(goal.x-last.x)/passed,vy=(goal.y-last.y)/passed,vz=(goal.z-last.z)/passed
        for(let s=1;s<=steps;s++){
          at.lerpVectors(last,goal,s/steps)
          push.copy(air).sub(speed)
          push.multiplyScalar(DRAG*push.length()*stir(time-passed+s*dt,i))
          push.x+=k*(at.x-place.x)+c*(vx-speed.x)
          push.y+=k*(at.y-place.y)+c*(vy-speed.y)
          push.z+=k*(at.z-place.z)+c*(vz-speed.z)
          speed.addScaledVector(push,dt)
          place.addScaledVector(speed,dt)
        }
        // A shirt goes no further than it is wide.
        push.subVectors(place,goal)
        const far=push.length(),limit=2.4*most
        if(far>limit){
          place.copy(goal).addScaledVector(push,limit/far)
          speed.multiplyScalar(limit/far)
        }
        last.copy(goal)
      }
      turn.copy(root.quaternion).multiply(bones[part.bone].quaternion).invert()
      part.off.subVectors(place,goal).applyQuaternion(turn)
    })
    for(const {shape,own,late} of this.garments){
      let round=0
      for(const {slot,ways,off,most} of own){
        ways.forEach((way,i)=>{shape[slot+i]=most*Math.tanh(Math.max(0,off.dot(way))/most)})
        if(late!==null&&ways.length===1)round+=.25*(off.x*ways[0].z-off.z*ways[0].x)
      }
      if(late!==null)shape[late]=twist.most*Math.tanh(round/twist.most)
    }
    this.time=time
  }
}
const TAU=2*Math.PI
// Push of the air on a square metre of light knit, over its weight, for the
// share of it that hangs free.
const DRAG=.27
