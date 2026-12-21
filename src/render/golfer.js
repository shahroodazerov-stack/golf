import * as T from 'three'
import { mesh, box, texture, disposeScene } from './common.js'
import { poloMaterial, pantsMaterial, collar, waistband } from './apparel.js'
import { cap, complexion, sculptFace, smoothSkin } from './portrait.js'
import { facialTargets, Expression } from './expression.js'
import { lobBlade, lobHosel, polishedSteel } from './wedgeSteel.js'
import { driver, threeWood } from './woods.js'
import { holdClub } from './club-fit.js'
import { putterHead } from './putter.js'
import { Hand, handMaterial } from './hands.js'
import { shoes, plantFoot } from './footwear.js'
import { tailor, shoulderTargets } from './tailor.js'
import { swingPose, jointBetween } from './swing.js'

const V=(...a)=>new T.Vector3(...a)
const up=V(0,1,0)
const forward=V(0,0,1)
const qBetween=(a,b)=>new T.Quaternion().setFromUnitVectors(a.normalize(),b.normalize())
const mat=(color,roughness=.82,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})

function ellipse(group,material,x,y,z,w,h,d){
  const obj=mesh(group,new T.SphereGeometry(1,26,16),material,x,y,z)
  obj.scale.set(w,h,d)
  return obj
}

function taper(group,material,a,b,r1,r2,segments=16) {
  const obj=mesh(group,new T.CylinderGeometry(r2,r1,a.distanceTo(b),segments),material)
  obj.position.lerpVectors(a,b,.5)
  obj.quaternion.copy(qBetween(up.clone(),b.clone().sub(a)))
  return obj
}

// The toe is taller than the heel. Round the sole and topline so a
// glint follows the edge as the player hinges and releases the wrists.
function wedgeBlade(holder){
  const satin=mat(0x6b767c,.37,.68)
  const profile=new T.Shape()
  profile.moveTo(-.019,.006)
  profile.lineTo(-.015,-.015)
  profile.quadraticCurveTo(.011,-.021,.048,-.037)
  profile.quadraticCurveTo(.069,-.044,.067,-.016)
  profile.quadraticCurveTo(.065,.012,.045,.014)
  profile.lineTo(.002,.014)
  profile.closePath()
  const face=new T.ExtrudeGeometry(profile,{
    depth:.006,bevelThickness:.0018,bevelSize:.0022,bevelSegments:3,curveSegments:8
  })
  face.rotateY(-Math.PI/2)
  face.rotateZ(.75)
  mesh(holder,face,satin,.009,1,0)
  taper(holder,satin,V(0,.95,0),V(.015,.993,-.012),.006,.009)
}

// The same club uses a different fit for a raised tee, a full swing
// with the lob wedge, or an address with the putter.
function equipmentFit(index,type,height,rotation,pose){
  if(index<=1&&height>.039)return 'tee'
  if(index===12&&!rotation)return 'full'
  if(index===13&&type==='Putt'&&!rotation&&(!pose.palm||pose.putterStroke))return 'stroke'
  return 'standard'
}

function addEquipment(holder,club,fit,height) {
  disposeScene(holder)
  if(club.index===0)return driver(holder,swingPose(0,club,'Full',1,height),height)
  const grip=mat(0x191919)
  taper(holder,grip,V(0,-.12,0),V(0,.16,0),.014,.011)
  if(club.index===1)return threeWood(holder,fit==='tee')
  if(club.index===12){
    const fullWedge=fit==='full'
    const steel=polishedSteel('shaft')
    taper(holder,steel,V(0,.153,0),V(0,.926,0),.005,.0034)
    // Full swings supply only a shaft direction. Correct for their
    // different lie and roll at impact without changing either hand.
    const offset=fullWedge?V(.009,-.0075,0):V()
    const hosel=mesh(holder,lobHosel(offset),polishedSteel('hosel'))
    const face=mesh(holder,lobBlade(),polishedSteel('face'))
    face.position.copy(offset)
    if(fullWedge)for(const part of [face,hosel]){
      part.position.applyAxisAngle(up,2.62)
      part.rotateOnWorldAxis(up,2.62)
    }
    return
  }
  if(club.index===13){
    const steel=polishedSteel('shaft')
    taper(holder,steel,V(0,.153,0),V(0,.934,0),.005,.0037)
    putterHead(holder,steel,fit==='stroke')
    return
  }
  const steel=mat(0xc7ccce,.22,.65),black=mat(0x272936,.23,.64)
  const wedge=club.index===11
  if(wedge)steel.color.set(0x5c636a)
  taper(holder,steel,V(0,.153,0),V(0,.992,0),.005,.0034)
  taper(holder,steel,V(0,.94,0),V(0,.99,0),.006,.009)
  if(wedge){
    wedgeBlade(holder)
  }else{
    const blade=box(holder,steel,-.005,.99,0,.014,.037,.102)
    blade.rotation.z=.51
    box(holder,black,-.011,.99,0,.004,.011,.085)
  }
}

export async function loadPlayer() {
  const get=async file=>{
    const r=await fetch(import.meta.env.BASE_URL+'assets/player.'+file)
    if(!r.ok)throw new Error('Missing golfer geometry')
    return file==='json'?r.json():r.arrayBuffer()
  }
  const [rig,data]=await Promise.all([get('json'),get('bin')])
  return buildPlayer(rig,data,texture('complexion.webp'))
}

// The base figure has separate cut-off fingers and feet under the old
// mitts and shoes, plus a patch between the lips. Remove the hidden
// islands before computing the skin and facial expression normals.
function trimSkin(geo,rig){
  const {position,uv,skinIndex}=geo.attributes
  const index=geo.index.array,faces=[]
  for(let i=0;i<index.length;i+=3){
    const a=index[i],x=position.getX(a),y=position.getY(a)
    if(y<.95)continue
    if(Math.abs(x)>.48&&uv.getY(a)<.23)continue
    if(y>1.56&&uv.getX(a)>.75&&uv.getY(a)<.14)continue
    faces.push(a,index[i+1],index[i+2])
  }
  geo.setIndex(faces)
  // Leave the open ends of the forearms on the lower arm bones. The
  // fitted wrists bridge to the moving palms and cover these edges.
  for(const side of ['L','R']){
    const hand=rig.names.indexOf('hand'+side),arm=rig.names.indexOf('lower'+side)
    const end=V(...rig.pivots[hand])
    const axis=end.clone().sub(V(...rig.pivots[arm])).normalize()
    for(let i=0;i<position.count;i++){
      let wrist=false
      for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===hand){
        skinIndex.setComponent(i,j,arm)
        wrist=true
      }
      if(!wrist)continue
      const p=V().fromBufferAttribute(position,i)
      const depth=p.clone().sub(end).dot(axis)
      p.lerp(end,T.MathUtils.smoothstep(depth,-.041,-.009))
      position.setXYZ(i,p.x,p.y,p.z)
    }
  }
}

export function buildPlayer(rig,data,skinMap){
  let offset=0
  function read(type,count,n) {
    const arr=new type(data,offset,count*n)
    offset+=arr.byteLength
    return new T.BufferAttribute(arr,n)
  }
  const geometry={}
  for(const [name,count,indices] of rig.groups) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',read(Float32Array,count,3))
    g.setAttribute('uv',read(Float32Array,count,2))
    g.setAttribute('skinIndex',read(Uint8Array,count,4))
    g.setAttribute('skinWeight',read(Float32Array,count,4))
    g.setIndex(read(Uint32Array,indices,1))
    // Tuck the tail into the trousers. The narrow strip under the belt
    // moves with the pelvis even when the spine and hips twist apart.
    if(name==='polo'||name==='pants'){
      const {position,skinIndex,skinWeight}=g.attributes
      for(let i=0;i<count;i++){
        const y=position.getY(i)
        if(name==='polo'?y>1.158:y<.987)continue
        const t=name==='polo'?T.MathUtils.smoothstep(y,1.06,1.158):1-T.MathUtils.smoothstep(y,.987,1.041)
        const taper=name==='polo'?.78+.22*T.MathUtils.smoothstep(y,1.008,1.094):1-.09*T.MathUtils.smoothstep(y,1.038,1.081)
        position.setX(i,position.getX(i)*taper)
        position.setZ(i,.024+(position.getZ(i)-.024)*taper)
        if(name==='pants')position.setY(i,Math.min(y,1.061))
        if(t<1){
          let slot=0
          for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===0||skinWeight.getComponent(i,j)<skinWeight.getComponent(i,slot))slot=j
          let rest=1
          for(let j=0;j<4;j++)if(j!==slot){
            const w=skinWeight.getComponent(i,j)*t
            skinWeight.setComponent(i,j,w)
            rest-=w
          }
          skinIndex.setComponent(i,slot,0)
          skinWeight.setComponent(i,slot,rest)
        }
      }
    }
    tailor(g,name)
    if(name==='skin'){
      trimSkin(g,rig)
      sculptFace(g)
    }
    g.computeVertexNormals()
    if(name==='polo')shoulderTargets(g)
    if(name==='skin'){
      smoothSkin(g)
      facialTargets(g)
    }
    geometry[name]=g
  }
  return {rig,geometry,skinMap}
}

export class Golfer {
  constructor(scene,asset,caddie=false) {
    const {rig,geometry}=asset
    this.root=new T.Group()
    scene.add(this.root)
    this.bones={}
    this.bind={}
    const bones=rig.names.map((name,i)=>{
      const b=new T.Bone()
      b.name=name
      b.position.fromArray(rig.pivots[i])
      this.root.add(b)
      this.bones[name]=b
      this.bind[name]=b.position.clone()
      return b
    })
    this.root.updateMatrixWorld(true)
    const skeleton=new T.Skeleton(bones)
    this.skeleton=skeleton
    const red=caddie?mat(0x7ba3bc):poloMaterial()
    const slacks=caddie?mat(0xc2c6c8):pantsMaterial()
    const leather=mat(0x202124,.31),trim=mat(0x555459,.44),glove=mat(0xefefed)
    const skin=caddie?mat(0x9e8879,.62):complexion(asset.skinMap)
    this.materials={polo:red,pants:slacks,skin}
    for(const [name,g] of Object.entries(geometry)){
      const material=this.materials[name]
      if(caddie && name==='pants'){
        material.onBeforeCompile=shader=>{
          shader.vertexShader='varying float hem;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nhem=position.y;')
          shader.fragmentShader='varying float hem;\n'+shader.fragmentShader.replace(
            '#include <map_fragment>',
            'if(hem<.59)diffuseColor.rgb=vec3(.365,.286,.234);')
        }
      }
      material.side=T.DoubleSide
      const m=new T.SkinnedMesh(g,material)
      m.bind(skeleton,new T.Matrix4())
      if(name==='polo')this.yoke=m.morphTargetInfluences
      if(name==='skin')this.expression=new Expression(this.bones.head,m)
      m.frustumCulled=false
      m.castShadow=m.receiveShadow=true
      this.root.add(m)
    }
    const {head,torso,pelvis}=this.bones
    cap(head,caddie)
    if(caddie){
      // The gap above the adjustable strap reveals a patch of dark hair.
      ellipse(head,leather,0,.079,-.102,.038,.026,.013)
      ellipse(head,mat(0xefefe9),0,.057,-.11,.057,.009,.005)
      ellipse(head,leather,0,.012,-.071,.064,.042,.027)
    }
    const handSkin=handMaterial(caddie,false,asset.skinMap),handGlove=handMaterial(false,true)
    this.hands={}
    this.contacts={}
    for(let side of [-1,1]) {
      const tag=side===1?'L':'R'
      this.contacts[tag]=shoes(this.bones['foot'+tag],side,caddie)
      if(caddie)mesh(this.bones['foot'+tag],new T.CylinderGeometry(.047,.043,.066,16),glove,0,.047,.008)
      this.hands[tag]=new Hand(this.root,this.bones['hand'+tag],side,caddie,handSkin,handGlove)
    }
    collar(torso,caddie)
    waistband(pelvis,leather,trim,caddie?leather:slacks)
    this.club=new T.Group()
    this.root.add(this.club)
  }

  setExposure(value){
    if(this.exposure===value)return
    this.exposure=value
    this.root.traverse(child=>{
      if(!child.material?.color)return
      child.castShadow=value>.26
      const m=child.material
      if(!m.userData.sunlight){
        m.userData.sunlight={value}
        // Retain the skin and garment programs when exposure changes.
        const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
        m.customProgramCacheKey=()=>key+'-exposed'
        m.onBeforeCompile=(shader,renderer)=>{
          compile.call(m,shader,renderer)
          shader.uniforms.sunlight=m.userData.sunlight
          shader.fragmentShader='uniform float sunlight;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            'outgoingLight*=sunlight;\n#include <opaque_fragment>')
        }
      }
      m.userData.sunlight.value=m.userData.polished?Math.sqrt(value):value
    })
  }

  update(origin,aim,club,type,time,power,groundY,customPose,course) {
    const pose=customPose??swingPose(time,club,type,power,origin.y-groundY)
    const rotation=pose.clubQ
    const fit=equipmentFit(club.index,type,origin.y-groundY,rotation,pose)
    if(this.index!==club.index||this.fit!==fit) {
      const equipment=addEquipment(this.club,club,fit,origin.y-groundY)
      this.fitted=typeof equipment==='object'?equipment:null
      this.squareRoll=this.fitted?0:equipment??0
      this.fit=fit
      this.parts=this.club.children.map(part=>({
        part,position:part.position.clone(),rotation:part.quaternion.clone()
      }))
      this.clubRoll=0
      this.index=club.index
      this.exposure=null
    }
    // During a carry the club can roll independently of the hands. Work
    // from its fitted position each time so replay seeks never accumulate.
    const clubQ=rotation??qBetween(up.clone(),pose.shaft.clone())
    let roll=pose.clubRoll??0
    if(!rotation)roll+=this.squareRoll
    if(fit==='stroke'){
      // Keep the face square as the shaft swings past vertical.
      const line=V(1,0,0).applyQuaternion(clubQ.clone().invert())
      roll+=Math.atan2(-line.z,line.x)
    }
    if(!this.fitted&&this.clubRoll!==roll){
      const angle=new T.Quaternion().setFromAxisAngle(up,roll)
      for(const {part,position,rotation} of this.parts){
        part.position.copy(position).applyQuaternion(angle)
        part.quaternion.multiplyQuaternions(angle,rotation)
      }
      this.clubRoll=roll
    }
    const {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach,stance,heel,release}=pose
    this.expression?.set(pose)
    this.root.rotation.y=pose.yaw??Math.PI/2-aim
    if(pose.scale)this.root.scale.copy(pose.scale)
    else this.root.scale.set(1,.906,1)
    this.root.position.copy(origin).setY(groundY)
    if(pose.origin)this.root.position.copy(pose.origin)
    else this.root.position.addScaledVector(forward.clone().applyQuaternion(this.root.quaternion),-reach)
    const b=this.bones,p=this.bind
    function place(name,position,q) {
      b[name].position.copy(position)
      b[name].quaternion.copy(q)
    }
    function from(parent,child){
      return p[child].clone().sub(p[parent]).applyQuaternion(b[parent].quaternion).add(b[parent].position)
    }
    function segment(name,next,start,end) {
      place(name,start,qBetween(p[next].clone().sub(p[name]),end.clone().sub(start)))
    }
    place('pelvis',pelvis,hipQ)
    place('torso',pelvis,torsoQ)
    place('neck',from('torso','neck'),neckQ)
    place('head',from('neck','head'),headQ)
    this.club.position.copy(grip)
    let handAxis=shaft,handQ=clubQ
    if(this.fitted){
      handAxis=holdClub(this.club,this.parts,this.fitted,pose,this.root.scale,roll)
      handQ=qBetween(shaft.clone(),handAxis.clone()).multiply(clubQ)
    }else{
      this.club.quaternion.copy(clubQ)
      this.club.scale.set(1,shaftLength,1)
    }
    const raised=this.materials.polo.userData.raised
    const torsoUp=raised&&up.clone().applyQuaternion(torsoQ)
    for(let sign of [-1,1]) {
      const left=sign===1
      const side=left?'L':'R'
      const foot='foot'+side,shin='shin'+side,thigh='thigh'+side
      const upper='upper'+side,lower='lower'+side,hand='hand'+side
      const hip=from('pelvis',thigh)
      const lift=left?0:heel
      // Pivot about the ball of the trailing foot, keeping its toe planted.
      const yaw=sign*.125
      const footQ=new T.Quaternion().setFromEuler(new T.Euler(1.34*lift,yaw+lift*1.5,0,'YXZ'))
      const toe=V(0,-.075,.207)
      const ankle=V(sign*stance,.078,.03).add(toe.clone().applyAxisAngle(up,yaw))
        .sub(toe.applyQuaternion(footQ))
      const restY=ankle.y
      pose.step?.(sign,ankle,footQ)
      if(course)plantFoot(course,this.root,ankle,footQ,this.contacts[side],lift,ankle.y>restY)
      const knee=jointBetween(hip,ankle,V(sign*.12+heel*2.9,0,1-heel*.87),.439,.464,pose.bends?.[left?2:3])
      place(foot,ankle,footQ)
      segment(thigh,shin,hip,knee)
      segment(shin,foot,knee,ankle)
      const shoulder=from('torso',upper)
      pose.shoulder?.(sign,shoulder)
      const palm=grip.clone().addScaledVector(handAxis,-sign*.043)
      palm.x+=sign*.012
      if(!left)palm.lerp(shoulder.clone().add(V(-.019,-.621,.046)),release)
      pose.palm?.(sign,palm)
      const wrist=palm.clone().lerp(shoulder,.139)
      pose.wrist?.(sign,wrist)
      const pole=V(sign*.38,-.68,-.6).applyQuaternion(torsoQ)
      if(!left)pole.lerp(V(-.2,-1,-.28),pose.back).lerp(V(.8,-.9,.41),pose.follow)
      else pole.lerp(V(-.175,-.48,-1),pose.follow)
      pose.pole?.(sign,pole)
      const elbow=jointBetween(shoulder,wrist,pole,.291,.303,pose.bends?.[left?0:1])
      if(raised){
        const lift=elbow.clone().sub(shoulder).normalize().dot(torsoUp)
        const i=left?0:1
        raised.setComponent(i,T.MathUtils.smoothstep(lift,-.81,.56))
        if(this.yoke)this.yoke[i]=T.MathUtils.smoothstep(lift,-.47,.19)
      }
      segment(upper,lower,shoulder,elbow)
      segment(lower,hand,elbow,wrist)
      place(hand,palm,handQ)
      pose.hand?.(sign,b[hand].quaternion)
      this.hands[side].fit(elbow,from(lower,hand),this.club,club.index===13,pose)
    }
  }
}
