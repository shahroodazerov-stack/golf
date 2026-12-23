import * as T from 'three'
import { mesh, texture, disposeScene } from './common.js'
import { poloMaterial, pantsMaterial, waistband } from './apparel.js'
import { collarMaterial, collarShape } from './collar.js'
import { cap, complexion, fair, sculptFace, smoothSkin } from './portrait.js'
import { facialTargets, Expression } from './expression.js'
import { driver, threeWood } from './woods.js'
import { holdClub, holdShaft, setDelivery } from './club-fit.js'
import { iron } from './iron.js'
import { putter } from './putter.js'
import { Hand, handMaterial, CUFF } from './hands.js'
import { shoes, plantFoot } from './footwear.js'
import { footAt } from './footwork.js'
import { clearTrunk } from './ribs.js'
import { underCanopy } from './shade.js'
import { hangShirt, tailor, shoulderTargets } from './tailor.js'
import { swingPose, jointBetween } from './swing.js'
import { describe, wearing, recordedShapes } from './drape.js'
import { Sway, swayShapes } from './sway.js'
import { caddieLegs, legMaterials } from './legs.js'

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

// The same club uses a different fit for a raised tee, a full swing
// with the lob wedge, or an address with the putter.
function equipmentFit(index,type,height,rotation,pose){
  if(index<=11&&height>.039)return 'tee'
  if(index===12)return pose.deliveryType??'Chip'
  if(index===13&&type==='Putt'&&!rotation&&(!pose.palm||pose.putterStroke))return 'stroke'
  return 'standard'
}

function addEquipment(holder,club,height) {
  disposeScene(holder)
  const type=club.index===12?'Chip':club.index===13?'Putt':'Full'
  const impact=swingPose(0,club,type,1,height)
  if(club.index===0)return driver(holder,impact,height)
  if(club.index===1)return threeWood(holder,impact,height)
  if(club.index===13)return {shaftScale:putter(holder,impact)}
  return iron(holder,club.index,impact,height)
}

export async function loadPlayer() {
  const get=async file=>{
    const r=await fetch(import.meta.env.BASE_URL+'assets/player.'+file)
    if(!r.ok)throw new Error('Missing golfer geometry')
    return file==='json'?r.json():r.arrayBuffer()
  }
  const cloth=async file=>{
    const r=await fetch(import.meta.env.BASE_URL+'assets/drape.'+file)
    if(!r.ok)throw new Error('Missing recorded cloth')
    return file==='json'?r.json():r.arrayBuffer()
  }
  const [rig,data,drape,shapes]=await Promise.all([get('json'),get('bin'),cloth('json'),cloth('bin')])
  return buildPlayer(rig,data,texture('complexion.webp'),drape,shapes)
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
  // Each forearm ends in one flat ring on the lower arm bone. The skin of the
  // fitted wrist starts from the same points, so the two are sewn together.
  const beyond=new Set(),cuffs={}
  for(const side of ['L','R']){
    const hand=rig.names.indexOf('hand'+side),arm=rig.names.indexOf('lower'+side)
    const end=V(...rig.pivots[hand])
    const axis=end.clone().sub(V(...rig.pivots[arm])).normalize()
    // Round the last of the forearm, where the skin of the wrist takes over.
    for(let i=0;i<position.count;i++){
      const p=V().fromBufferAttribute(position,i).sub(end),depth=p.dot(axis)
      if(depth>-.05||depth<-.1)continue
      const out=p.clone().addScaledVector(axis,-depth),r=out.length()
      if(r>.05||r<.01)continue
      out.multiplyScalar(T.MathUtils.lerp(1,(.0255+.02*Math.max(0,-.055-depth))/r,T.MathUtils.smoothstep(depth,-.1,-.062)))
      p.copy(end).addScaledVector(axis,depth).add(out)
      position.setXYZ(i,p.x,p.y,p.z)
    }
    const ring=[],side1=V(),side2=V()
    side1.crossVectors(V(0,1,0),axis).normalize()
    side2.crossVectors(axis,side1)
    for(let i=0;i<position.count;i++){
      let wrist=false
      for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===hand){
        skinIndex.setComponent(i,j,arm)
        wrist=true
      }
      if(!wrist)continue
      const p=V().fromBufferAttribute(position,i)
      const depth=p.clone().sub(end).dot(axis)
      if(depth>-.05&&depth<-.029){
        p.sub(end).projectOnPlane(axis).setLength(.02555).addScaledVector(axis,-CUFF)
        ring.push({p:p.clone(),angle:Math.atan2(p.dot(side2),p.dot(side1))})
        p.add(end)
      }else if(depth>=-.029)beyond.add(i)
      position.setXYZ(i,p.x,p.y,p.z)
    }
    // Points on both sides of the texture's seam stand in one place.
    ring.sort((a,b)=>a.angle-b.angle)
    cuffs[side]=ring.filter(({angle},i)=>!i||angle-ring[i-1].angle>1e-4)
  }
  const kept=[]
  for(let i=0;i<faces.length;i+=3){
    if(!beyond.has(faces[i])&&!beyond.has(faces[i+1])&&!beyond.has(faces[i+2]))kept.push(faces[i],faces[i+1],faces[i+2])
  }
  geo.setIndex(kept)
  return cuffs
}

// The arm and the sleeve around it are nearly the same width just above the
// hem, and specks of skin show through the cloth. Slim what is hidden and
// let the cuff stand a little way off. No one can see the skin farther up, and
// in a full finish a shoulder would come through the shirt, so leave it out.
function clearSleeves(skin,polo,rig){
  const p=V(),{position}=skin.attributes,cloth=polo.attributes.position
  const covered=new Uint8Array(position.count)
  for(let i=0;i<position.count;i++)covered[i]=position.getY(i)<1.462&&Math.abs(position.getX(i))<.2?1:0
  for(const side of ['L','R']){
    const from=V(...rig.pivots[rig.names.indexOf('upper'+side)])
    const axis=V(...rig.pivots[rig.names.indexOf('lower'+side)]).sub(from).normalize()
    let hem=0
    for(let i=0;i<cloth.count;i++){
      const depth=p.fromBufferAttribute(cloth,i).sub(from).dot(axis)
      if(p.addScaledVector(axis,-depth).length()<.075)hem=Math.max(hem,depth)
    }
    for(let i=0;i<cloth.count;i++){
      const depth=p.fromBufferAttribute(cloth,i).sub(from).dot(axis)
      p.addScaledVector(axis,-depth)
      if(depth<hem-.08||p.length()>.075)continue
      p.multiplyScalar(1+.09*T.MathUtils.smoothstep(depth,hem-.08,hem-.01)).addScaledVector(axis,depth).add(from)
      cloth.setXYZ(i,p.x,p.y,p.z)
    }
    for(let i=0;i<position.count;i++){
      const depth=p.fromBufferAttribute(position,i).sub(from).dot(axis)
      if(p.x*axis.x>-.09*Math.abs(axis.x)&&p.y>-.3&&p.y<.1&&depth<hem-.055)covered[i]=1
      p.addScaledVector(axis,-depth)
      if(depth<.09||depth>hem||p.length()>.075)continue
      p.multiplyScalar(1-.17*T.MathUtils.smoothstep(hem-depth,-.004,.02)).addScaledVector(axis,depth).add(from)
      position.setXYZ(i,p.x,p.y,p.z)
    }
  }
  const index=skin.index.array,seen=[]
  for(let i=0;i<index.length;i+=3){
    if(!covered[index[i]]||!covered[index[i+1]]||!covered[index[i+2]])seen.push(index[i],index[i+1],index[i+2])
  }
  skin.setIndex(seen)
}

export function buildPlayer(rig,data,skinMap,drape=null,shapes=null){
  let cuffs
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
        const taper=name==='polo'?.78+.22*T.MathUtils.smoothstep(y,1.008,1.08):1-.09*T.MathUtils.smoothstep(y,1.038,1.081)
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
    if(name==='polo')hangShirt(g)
    if(name==='skin'){
      cuffs=trimSkin(g,rig)
      sculptFace(g)
    }
    g.computeVertexNormals()
    if(name==='polo')shoulderTargets(g)
    if(name==='skin'){
      smoothSkin(g)
      const {position,normal}=g.attributes
      for(const side of ['L','R']){
        const end=V(...rig.pivots[rig.names.indexOf('hand'+side)])
        const axis=end.clone().sub(V(...rig.pivots[rig.names.indexOf('lower'+side)])).normalize()
        const v=V(),n=V()
        for(let i=0;i<position.count;i++){
          v.fromBufferAttribute(position,i).sub(end)
          const depth=v.dot(axis),round=T.MathUtils.smoothstep(depth,-.088,-.058)
          if(v.lengthSq()>.1**2||!round||depth>-.03)continue
          // The light must run on into the skin of the wrist without a step.
          v.projectOnPlane(axis).normalize().addScaledVector(axis,.02)
          n.fromBufferAttribute(normal,i).lerp(v,round).normalize()
          normal.setXYZ(i,n.x,n.y,n.z)
        }
      }
      facialTargets(g)
    }
    geometry[name]=g
  }
  clearSleeves(geometry.skin,geometry.polo,rig)
  if(shapes)recordedShapes(geometry,drape,shapes)
  geometry.collar=collarShape(geometry.polo)
  swayShapes(geometry,rig)
  return {rig,geometry,skinMap,drape,cuffs}
}

export class Golfer {
  constructor(scene,asset,caddie=false) {
    const {rig}=asset
    const geometry=caddie&&asset.geometry.pants?{...asset.geometry,...caddieLegs(asset)}:asset.geometry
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
    const {drape}=asset
    const red=poloMaterial(drape,caddie?{color:0x7ba3bc,badge:false}:{})
    const slacks=pantsMaterial(drape,caddie?{color:0xa9adaf,shorts:true}:{})
    const leather=mat(0x0f0f10,.6),trim=mat(0x9a9ca0,.3,1)
    const skin=complexion(asset.skinMap,caddie?fair:null)
    this.materials={polo:red,pants:slacks,skin,collar:collarMaterial(caddie?0x6c93ad:0x690708),...(caddie&&legMaterials(fair))}
    const loose=[]
    for(const [name,g] of Object.entries(geometry)){
      const material=this.materials[name]
      material.side=T.DoubleSide
      const m=new T.SkinnedMesh(g,material)
      m.bind(skeleton,new T.Matrix4())
      if(name==='polo')this.yoke=m.morphTargetInfluences
      // The collar goes wherever the shirt goes.
      if(name==='collar')m.morphTargetInfluences=this.yoke
      else if((name==='polo'||name==='pants')&&drape)(this.drapes??=[]).push({material,shape:m.morphTargetInfluences,first:name==='polo'?2:0})
      if(name!=='skin')loose.push(m)
      if(name==='skin')this.expression=new Expression(this.bones.head,m)
      m.frustumCulled=false
      m.castShadow=m.receiveShadow=true
      this.root.add(m)
    }
    this.sway=new Sway(this,loose)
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
      this.hands[tag]=new Hand(this.root,this.bones['hand'+tag],side,caddie,handSkin,handGlove,asset.cuffs?.[tag])
    }
    waistband(pelvis,leather,trim,caddie?leather:slacks)
    this.club=new T.Group()
    this.root.add(this.club)
  }

  setExposure(value,lower=1,cast=value>.26){
    if(this.exposure===value&&this.lowerExposure===lower&&this.cast===cast)return
    this.exposure=value
    this.lowerExposure=lower
    this.cast=cast
    this.root.traverse(child=>{
      if(!child.material?.color)return
      child.castShadow=cast
      const m=child.material
      // A mirror-like shaft still reflects open sky when the player is in shade.
      if(m.userData.reflectsSky)return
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
      m.userData.sunlight.value=m.userData.polished?Math.sqrt(value):m===this.materials.pants?value*lower:value
    })
  }

  // Where each shoe presses on the turf: its middle, and half its length
  // as a vector. A raised heel leaves only the toe on the ground.
  soles(course,marks){
    for(const [i,side] of ['L','R'].entries()){
      const foot=this.bones['foot'+side],[heel,toe]=[-.045,.165].map(z=>V(0,-.078,z))
      foot.updateWorldMatrix(true,false)
      const [a,b]=[heel,toe].map(p=>{
        foot.localToWorld(p)
        return this.root.visible?1-T.MathUtils.smoothstep(p.y-course.height(p.x,p.z),-.002,.03):0
      })
      if(Math.max(a,b)<.02){marks[i].set(1e5,0,0,0);continue}
      const from=heel.clone().lerp(toe,(1-a)*.86),to=toe.clone().lerp(heel,(1-b)*.86)
      marks[i].set((from.x+to.x)/2,(from.z+to.z)/2,(to.x-from.x)/2,(to.z-from.z)/2)
    }
  }

  update(origin,aim,club,type,time,power,groundY,customPose,course) {
    const pose=customPose??swingPose(time,club,type,power,origin.y-groundY)
    const rotation=pose.clubQ
    const height=origin.y-groundY
    const fit=equipmentFit(club.index,type,height,rotation,pose)
    const changed=this.index!==club.index||this.fit!==fit
    if(this.index!==club.index||changed&&club.index<12) {
      this.equipment=addEquipment(this.club,club,height)
      // A new club comes after the rest of the scene was set under the trees.
      if(this.root.parent?.userData.dressed)underCanopy(this.club)
      this.parts=this.club.children.map(part=>({
        part,position:part.position.clone(),rotation:part.quaternion.clone()
      }))
      this.clubRoll=0
      this.index=club.index
      this.exposure=null
    }
    if(club.index===12&&(changed||fit==='Splash'&&Math.abs(this.height-height)>.00001)){
      setDelivery(this.equipment,swingPose(0,club,fit,1,height))
      this.height=height
    }
    this.fit=fit
    // During a carry the club can roll independently of the hands. Work
    // from its fitted position each time so replay seeks never accumulate.
    const clubQ=rotation??qBetween(up.clone(),pose.shaft.clone())
    let roll=pose.clubRoll??0
    if(fit==='stroke'||!rotation&&this.equipment.axis){
      // Keep the face square as the shaft swings past vertical.
      const line=V(1,0,0).applyQuaternion(clubQ.clone().invert())
      const correction=Math.atan2(-line.z,line.x)
      if(this.equipment.axis)clubQ.multiply(new T.Quaternion().setFromAxisAngle(up,correction))
      else roll+=correction
    }
    if(this.clubRoll!==roll){
      const angle=new T.Quaternion().setFromAxisAngle(up,roll)
      for(const {part,position,rotation} of this.parts){
        part.position.copy(position).applyQuaternion(angle)
        part.quaternion.multiplyQuaternions(angle,rotation)
      }
      this.clubRoll=roll
    }
    const {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,reach,stance,heel,release}=pose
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
    // The bones share a parent in this rig. Carry the proximal
    // rotation down each arm before aiming at the next joint. Aiming
    // both segments from rest can twist the elbow nearly 180 degrees.
    function segment(name,next,start,end,parent){
      const axis=p[next].clone().sub(p[name])
      if(parent)axis.applyQuaternion(parent)
      const q=qBetween(axis,end.clone().sub(start))
      if(parent)q.multiply(parent)
      place(name,start,q)
    }
    place('pelvis',pelvis,hipQ)
    place('torso',pelvis,torsoQ)
    place('neck',from('torso','neck'),neckQ)
    place('head',from('neck','head'),headQ)
    this.club.position.copy(grip)
    if(pose.gripOffset)this.club.position.addScaledVector(shaft,pose.gripOffset)
    let handAxis=shaft,handGrip=this.club.position,handQ=clubQ
    if(this.equipment.alignment){
      handAxis=holdClub(this.club,this.equipment,pose,this.root.scale)
    }else{
      const physical=holdShaft(this.club,clubQ,this.root.scale,this.equipment)
      if(physical){
        handGrip=physical.grip
        handAxis=physical.axis
      }
    }
    if(handAxis!==shaft)handQ=qBetween(shaft.clone(),handAxis.clone()).multiply(clubQ)
    if(pose.hinge&&this.equipment.blade)handQ.multiply(new T.Quaternion().setFromAxisAngle(up,pose.hinge))
    const raised=this.materials.polo.userData.raised
    const torsoUp=raised&&up.clone().applyQuaternion(torsoQ)
    // Some of the turn comes from the hip as the feet stay planted.
    const pivot=new T.Quaternion().slerp(hipQ,.69)
    for(let sign of [-1,1]) {
      const left=sign===1
      const side=left?'L':'R'
      const foot='foot'+side,shin='shin'+side,thigh='thigh'+side
      const upper='upper'+side,lower='lower'+side,hand='hand'+side
      const hip=from('pelvis',thigh)
      const lift=left?0:heel
      // Pivot about the ball of the trailing foot, keeping its toe planted.
      const {ankle,rotation:footQ}=footAt(sign,stance,lift)
      const restY=ankle.y
      pose.step?.(sign,ankle,footQ)
      if(course)plantFoot(course,this.root,ankle,footQ,this.contacts[side],lift,pose.air?.[left?0:1]??(ankle.y>restY))
      const knee=jointBetween(hip,ankle,V(sign*.12+heel*2.9,0,1-heel*.87),.439,.464,pose.bends?.[left?2:3],pose.kneeEase)
      place(foot,ankle,footQ)
      segment(thigh,shin,hip,knee,pivot)
      segment(shin,foot,knee,ankle)
      const shoulder=from('torso',upper)
      pose.shoulder?.(sign,shoulder)
      const palm=handGrip.clone().addScaledVector(handAxis,-sign*.043)
      palm.x+=sign*(club.index===13?.012:.009)
      if(!left)palm.lerp(shoulder.clone().add(V(-.019,-.621,.046)),release)
      pose.palm?.(sign,palm,handAxis)
      if(pose.extendShoulder){
        // Let the shoulder slide forward as the hand reaches full
        // extension. Keep the elbow off the locked-arm limit.
        const d=palm.distanceTo(shoulder)
        const extra=d-.68
        const travel=.5*(extra+Math.hypot(extra,.018))
        shoulder.lerp(palm,pose.extendShoulder*Math.min(.045,travel)/Math.max(.1,d))
      }
      if(pose.slide){
        // The blade slides back over the ribs until the arm is long.
        const d=palm.distanceTo(shoulder),room=Math.max(0,.685-d),most=pose.slide[left?0:1]
        if(most>0&&room>0)shoulder.addScaledVector(shoulder.clone().sub(palm),room/(1+(room/most)**3)**(1/3)/d)
      }
      const wrist=palm.clone().lerp(shoulder,.139)
      pose.wrist?.(sign,wrist)
      place(hand,palm,handQ)
      pose.hand?.(sign,b[hand].quaternion)
      const guide=wrist.clone()
      this.hands[side].seat(wrist,handGrip,handAxis,club.index,pose,shoulder)
      const pole=V(sign*.38,-.68,-.6).applyQuaternion(torsoQ)
      if(!left)pole.lerp(V(-.2,-1,-.28),pose.back).lerp(V(.8,-.9,.41),pose.follow)
      else pole.lerp(V(-.175,-.48,-1),pose.follow)
      pose.pole?.(sign,pole)
      // Keep the fitted elbow path near impact, then let the back of
      // the hand guide the forearm as the wrist hinges.
      const load=.16+.84*T.MathUtils.smoothstep(Math.abs(time)*30,.8,2.46)
      guide.lerp(wrist,load)
      const elbow=jointBetween(shoulder,guide,pole,.291,.303,pose.bends?.[left?0:1],pose.armEase??(club.index===13?0:.003*this.hands[side].hold*load))
      if(pose.solid)clearTrunk(sign,shoulder,elbow,guide,pose)
      if(raised){
        const direction=elbow.clone().sub(shoulder).normalize()
        const lift=direction.dot(torsoUp)
        // Don't raise a point of fabric above the shoulder as the
        // elbow folds across the chest under the opposite arm.
        const inside=direction.dot(V(-sign,0,0).applyQuaternion(torsoQ))
        const i=left?0:1
        raised.setComponent(i,T.MathUtils.smoothstep(lift,-.81,.56))
        if(this.yoke)this.yoke[i]=T.MathUtils.smoothstep(lift,-.47,.19)*(1-T.MathUtils.smoothstep(inside,0,.48))
      }
      segment(upper,lower,shoulder,elbow,torsoQ)
      segment(lower,hand,elbow,wrist,b[upper].quaternion)
      this.hands[side].fit(elbow,from(lower,hand),b[lower].quaternion,handGrip,club.index,pose)
    }
    if(this.drapes){
      const now=describe(b)
      for(const {material,shape,first} of this.drapes){
        const {wear,poses}=material.userData
        wearing(poses,now,wear)
        for(let i=0;i<wear.length;i++)shape[first+i]=wear[i]
      }
    }
  }
}
