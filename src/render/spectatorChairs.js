import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// From the low camera these three tiers pass overhead one by one.
// The same leg pose is used at every distance, with complete shoe soles
// and cantilevered seat pans for the view up through the frames.
function chairParts(){
  const cushion=new RoundedBoxGeometry(.618,.079,.488,3,.038)
  const back=new RoundedBoxGeometry(.609,.275,.071,3,.035)
  const arms=[],steel=[]
  cushion.translate(0,.375,.002)
  back.rotateX(-.143).translate(0,.912,-.264)
  const beam=(x,y,z,w,h,d)=>steel.push(new T.BoxGeometry(w,h,d).translate(x,y,z))
  for(const s of [-1,1]){
    const x=.315*s
    const bend=(points,radius)=>{
      const path=new T.CatmullRomCurve3(points.map(([y,z])=>new T.Vector3(x,y,z)))
      steel.push(new T.TubeGeometry(path,16,radius,6,false))
    }
    bend([[.909,-.284],[.701,-.251],[.551,-.235],[.446,-.191],[.358,-.095],[.291,-.069],[.013,-.068]],.02)
    bend([[.341,-.175],[.339,.116],[.316,.182],[.236,.201],[.008,.201]],.015)
    beam(x,.523,.132,.027,.375,.032)
    arms.push(new RoundedBoxGeometry(.069,.047,.452,2,.021).translate(x,.722,.026))
  }
  for(const h of [.071,.221])beam(0,h,-.068,.63,.036,.029)
  for(const z of [-.151,.139])beam(0,.329,z,.636,.024,.032)
  return [
    [steel,{color:0xc3d3e0,emissive:0x66717a,metalness:.23,roughness:.45}],
    [[cushion,back,...arms],{color:0x303842,roughness:.82}]
  ]
}

export function lowerSeats(scene,c,fans){
  const group=new T.Group()
  for(let row=0;row<3;row++){
    for(let col=-3;col<=3;col++){
      const y=[1.176,.537,.127][row],z=[.398,1.344,2.69][row]
      const x=[.03,.17,-.092][row]+col*.701+.21*z
      // Retain the blue tracksuit and dark shorts visible on the pan.
      let style
      if(row===1 && col===0)style={shirt:0xc475a9,trousers:0x1c1d24,hem:1,skin:0x76422d}
      if(row===1 && col===1)style={shirt:0x76c3ef,trousers:0x4da0da,hem:0}
      if(row===1 && col===-1)style={shirt:0x97332b,trousers:0x242a3a,hem:0}
      if(row===0)style={hem:1}
      fans.push({x,y,z,yaw:row===0?-.379:-.183,seated:true,style,exposure:2.14})
    }
  }
  for(const [parts,finish] of chairParts()){
    const geometry=mergeGeometries(parts)
    for(const part of parts)part.dispose()
    const batch=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(finish),fans.length)
    const pose=new T.Matrix4()
    fans.forEach(({x,y,z,yaw},i)=>batch.setMatrixAt(i,pose.makeRotationY(yaw*.41).setPosition(x,y,z)))
    group.add(batch)
  }
  group.position.copy(c.pin).add(new T.Vector3(1.12,2.23,-17.94))
  group.rotation.y=-.269
  group.visible=false
  scene.add(group)
  return group
}
