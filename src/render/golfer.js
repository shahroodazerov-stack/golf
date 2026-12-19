import * as T from 'three'
import { mesh, box, texture, disposeScene } from './common.js'
import { tailor } from './tailor.js'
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

function cap(head,dark,white) {
  const top=mesh(head,new T.SphereGeometry(1,36,18,0,Math.PI*2,0,1.63),dark,0,.069,-.003)
  top.scale.set(.089,.102,.114)
  top.position.z=.005
  // The cap band runs low at the back and clears the ears at the sides.
  const band=mesh(head,new T.CylinderGeometry(.089,.084,.03,48,1,true),dark,0,.056,.005)
  band.scale.z=1.28
  band.rotation.x=-.124
  const brim=ellipse(head,dark,0,.06,.13,.091,.006,.088)
  brim.rotation.x=.18
  for(let i=0;i<brim.geometry.attributes.position.count;i++) {
    const p=brim.geometry.attributes.position
    p.setY(i,p.getY(i)-3*p.getX(i)**2)
  }
  brim.geometry.computeVertexNormals()
  ellipse(head,dark,0,.171,-.003,.009,.005,.009)
  for(let i of [-1,1]){
    taper(head,white,V(-.012,.096,.119),V(.011,.099+i*.005,.118),.0017,.001)
    ellipse(head,dark,.055*i,.021,-.057,.012,.041,.036)
  }
}

// The club grip is closed through impact. When he acknowledges the
// crowd his right hand turns palm down with the fingers slightly flexed.
function openHand(parent,skin){
  const group=new T.Group()
  parent.add(group)
  ellipse(group,skin,0,0,.004,.042,.023,.054)
  ellipse(group,skin,.011,-.009,-.028,.025,.018,.038)
  for(let i=0;i<5;i++){
    const x=(i-1.5)*.019,len=[.056,.075,.08,.074][i]
    const path=i===4?
      [V(.024,-.003,-.025),V(.042,-.021,.002),V(.044,-.035,.031),V(.033,-.042,.049)]:
      [V(x,0,.024),V(x*1.15,.003,.04),V(x*1.16,-.003,.037+len*.54),V(x*1.22,-.012,.037+len*.78),V(x*1.26,-.026,.037+len*.96)]
    const curve=new T.CatmullRomCurve3(path)
    const radius=i===4?.012:i===0?.0086:.0095
    const tube=new T.TubeGeometry(curve,16,radius,8,false)
    const p=tube.attributes.position
    for(let j=0;j<=16;j++){
      const center=curve.getPointAt(j/16)
      const scale=1.15-.4*j/16+.063*Math.cos(j*1.15)
      for(let k=0;k<=8;k++){
        const idx=j*9+k
        const a=V().fromBufferAttribute(p,idx).sub(center).multiplyScalar(scale).add(center)
        p.setXYZ(idx,a.x,a.y,a.z)
      }
    }
    tube.computeVertexNormals()
    mesh(group,tube,skin)
    const end=path.at(-1),r=radius*.81
    ellipse(group,skin,end.x,end.y,end.z,r,r,r)
  }
  group.visible=false
  return group
}

function shoes(bone,side,black,trim) {
  const g=new T.Group()
  bone.add(g)
  g.rotation.y=side*.12
  g.scale.set(.93,1,.961)
  const sole=ellipse(g,trim,0,-.061,.063,.064,.018,.157)
  const top=ellipse(g,black,0,-.031,.07,.06,.054,.147)
  const instep=ellipse(g,black,0,-.002,.018,.054,.064,.096)
  for(let part of [sole,top,instep]) {
    const p=part.geometry.attributes.position
    for(let j=0;j<p.count;j++){
      const z=p.getZ(j)
      p.setX(j,p.getX(j)*(.96+.14*z))
      if(part===top) p.setY(j,p.getY(j)*(1-.38*z)-.28*z)
      if(part===sole)p.setY(j,p.getY(j)*.82+.4*z*z)
    }
    part.geometry.computeVertexNormals()
  }
  for(let j=0;j<8;j++){
    const z=[-.046,.006,.114,.173][j>>1]
    const spike=mesh(g,new T.CylinderGeometry(.011,.014,.009,7),0xbebcb3,j%2?.031:-.031,-.075,z)
    spike.position.y+=.005*((z-.063)/.14)**2
  }
  for(let j=0;j<5;j++)taper(g,trim,V(-.023,.046-.008*j,.063+.014*j),V(.023,.046-.008*j,.063+.014*j),.002,.002,6)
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

function addEquipment(holder,club) {
  disposeScene(holder)
  const grip=mat(0x191919),steel=mat(0xc7ccce,.22,.65), black=mat(0x272936,.23,.64)
  const wood=club.index<2, putter=club.index===13
  const wedge=club.index===11
  if(wedge)steel.color.set(0x5c636a)
  taper(holder,grip,V(0,-.12,0),V(0,.16,0),.014,.011)
  taper(holder,steel,V(0,.153,0),V(0,.992,0),.005,.0034)
  taper(holder,steel,V(0,.94,0),V(0,.99,0),.006,.009)
  if(wood) {
    ellipse(holder,black,-.037,1,-.021,.049,.029,.044)
    const face=ellipse(holder,steel,.007,1,-.018,.009,.023,.036)
    face.rotation.z=.18
  }else if(wedge){
    wedgeBlade(holder)
  }else{
    const blade=box(holder,steel,-.005,.99,0,putter?.026:.014,putter?.021:.037,.102)
    blade.rotation.z=putter?0:.51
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
    g.computeVertexNormals()
    geometry[name]=g
  }
  return {rig,geometry}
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
    const red=mat(caddie?0x7ba3bc:0x891010), slacks=mat(caddie?0xc2c6c8:0x29292a), capMat=mat(caddie?0xefefe9:0x232426)
    const leather=mat(0x202124,.31),trim=mat(0x555459,.44),glove=mat(0xefefed)
    const skin=mat(0xfff4e7,.62)
    if(caddie)skin.color.set(0x9e8879)
    else skin.map=texture('complexion.webp')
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
      m.frustumCulled=false
      m.castShadow=m.receiveShadow=true
      this.root.add(m)
    }
    const {head,torso,pelvis}=this.bones
    cap(head,capMat,glove)
    if(caddie){
      // The gap above the adjustable strap reveals a patch of dark hair.
      ellipse(head,leather,0,.079,-.102,.038,.026,.013)
      ellipse(head,capMat,0,.057,-.11,.057,.009,.005)
      ellipse(head,leather,0,.012,-.071,.064,.042,.027)
    }
    for(let side of [-1,1]) {
      const tag=side===1?'L':'R'
      const eye=ellipse(head,mat(0xa48f76),.031*side,.043,.082,.013,.005,.015)
      ellipse(head,leather,eye.position.x,.043,.096,.006,.005,.002)
      shoes(this.bones['foot'+tag],side,leather,caddie?glove:trim)
      if(caddie)mesh(this.bones['foot'+tag],new T.CylinderGeometry(.047,.043,.066,16),glove,0,.047,.008)
      const hand=this.bones['hand'+tag]
      const handMat=caddie?skin:side===1?glove:mat(0x78412d)
      this['wrist'+tag]=taper(this.root,handMat,V(),up.clone(),.032,.039)
      const grip=new T.Group()
      hand.add(grip)
      if(side<0&&!caddie){
        this.relaxed=openHand(hand,handMat)
        this.fist=grip
      }
      ellipse(grip,handMat,0,0,0,.038,.052,.036)
      for(let j=0;j<4;j++)ellipse(grip,handMat,-.018*side,-.03+j*.019,.014,.028,.012,.023)
      ellipse(grip,handMat,side*.019,.007,.023,.015,.041,.019).rotation.z=-side*.28
      // Fold each collar point down over the placket.
      const tab=new T.BufferGeometry()
      tab.setAttribute('position',new T.Float32BufferAttribute([
        .011*side,.585,.102, .086*side,.593,.05,
        .049*side,.516,.124, .102*side,.548,.089
      ],3))
      tab.setIndex(side>0?[0,2,1,1,2,3]:[0,1,2,1,3,2])
      tab.computeVertexNormals()
      mesh(torso,tab,red)
    }
    const band=mesh(torso,new T.CylinderGeometry(.082,.094,.054,36,1,true),red,0,.584,.022)
    band.scale.z=.991
    band.rotation.x=-.17
    // Underlay closes the collar when the player lowers his chin.
    ellipse(torso,red,0,.539,.069,.061,.057,.043)
    if(!caddie){
      // Small embroidered marks beneath the collar and on the chest.
      const stitch=mat(0xcfccc3)
      for(const [x,y,z,side] of [[0,.491,-.101,1],[.106,.451,.124,-1]]){
        const patch=ellipse(torso,stitch,x,y,z,.029,.004,.0024)
        patch.rotation.set(-.09,.19*(side-1),.11*side)
        ellipse(torso,stitch,x-.013,y+.007,z,.011,.003,.0023)
      }
    }
    box(torso,red,0,.508,.116,.026,.094,.009)
    for(let i=0;i<2;i++)ellipse(torso,0x65140f,0,.486+i*.028,.123,.004,.004,.003)
    const belt=mesh(pelvis,new T.CylinderGeometry(1,1.03,.049,48),leather,0,.07,.025)
    belt.scale.set(.169,1,.118)
    box(pelvis,trim,0,.07,.145,.063,.043,.009)
    for(const a of [-2.35,-1.36,-.65,.65,1.36,2.35]){
      const loop=box(pelvis,caddie?leather:slacks,.17*Math.sin(a),.07,.025+.12*Math.cos(a),.016,.061,.009)
      loop.rotation.y=a
    }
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
        m.onBeforeCompile=shader=>{
          shader.uniforms.sunlight=m.userData.sunlight
          shader.fragmentShader='uniform float sunlight;\n'+shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            'outgoingLight*=sunlight;\n#include <opaque_fragment>')
        }
      }
      m.userData.sunlight.value=value
    })
  }

  update(origin,aim,club,type,time,power,groundY,customPose) {
    if(this.index!==club.index) {
      addEquipment(this.club,club)
      this.index=club.index
      this.exposure=null
    }
    const pose=customPose??swingPose(time,club,type,power,origin.y-groundY)
    const {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach,stance,heel,release}=pose
    this.root.rotation.y=pose.yaw??Math.PI/2-aim
    if(pose.scale)this.root.scale.copy(pose.scale)
    else this.root.scale.set(1,.906,1)
    this.root.position.copy(origin).setY(groundY)
    if(pose.origin)this.root.position.copy(pose.origin)
    else this.root.position.addScaledVector(forward.clone().applyQuaternion(this.root.quaternion),-reach)
    if(this.relaxed){
      this.relaxed.visible=!!pose.relaxed
      this.fist.visible=!pose.relaxed
    }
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
    this.club.quaternion.copy(pose.clubQ??qBetween(up.clone(),shaft.clone()))
    this.club.scale.y=shaftLength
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
      pose.step?.(sign,ankle,footQ)
      const knee=jointBetween(hip,ankle,V(sign*.12+heel*2.9,0,1-heel*.87),.439,.464,pose.bends?.[left?2:3])
      place(foot,ankle,footQ)
      segment(thigh,shin,hip,knee)
      segment(shin,foot,knee,ankle)
      const shoulder=from('torso',upper)
      const palm=grip.clone().addScaledVector(shaft,-sign*.043)
      palm.x+=sign*.012
      if(!left)palm.lerp(shoulder.clone().add(V(-.019,-.621,.046)),release)
      pose.palm?.(sign,palm)
      const wrist=palm.clone().lerp(shoulder,.139)
      const pole=V(sign*.38,-.68,-.6).applyQuaternion(torsoQ)
      if(!left)pole.lerp(V(-.2,-1,-.28),pose.back).lerp(V(.8,-.9,.41),pose.follow)
      else pole.lerp(V(-.175,-.48,-1),pose.follow)
      pose.pole?.(sign,pole)
      const elbow=jointBetween(shoulder,wrist,pole,.291,.303,pose.bends?.[left?0:1])
      segment(upper,lower,shoulder,elbow)
      segment(lower,hand,elbow,wrist)
      place(hand,palm,this.club.quaternion)
      pose.hand?.(sign,b[hand].quaternion)
      const cuff=this['wrist'+side]
      cuff.position.lerpVectors(wrist,palm,.49)
      cuff.scale.x=cuff.scale.z=pose.relaxed?.82:1
      cuff.scale.y=wrist.distanceTo(palm)+(pose.relaxed?.001:.014)
      cuff.quaternion.copy(qBetween(up.clone(),palm.clone().sub(wrist)))
    }
  }
}
