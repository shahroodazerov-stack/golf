import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// From the low camera these three tiers pass overhead one by one.
// Moulded seats on bent steel tube, seen from below with their ribs, brackets
// and rubber feet, standing on the planks of the stand.
function chairParts(){
  const plastic=[],arms=[],steel=[],rubber=[]
  // The pan and back are shells with stiffening ribs on the hidden side.
  function shell(width,length,bow,place){
    const plate=new T.PlaneGeometry(width,length,14,12),under=plate.clone()
    for(const [geo,drop] of [[plate,0],[under,-.011]]){
      const p=geo.attributes.position
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)/width*2,v=p.getY(i)/length*2
        // Round the corners, dish the middle and roll the front edge over.
        const a=Math.max(0,Math.abs(u)-.72)/.28,b=Math.max(0,Math.abs(v)-.72)/.28
        const round=a*b?Math.max(a,b)/Math.hypot(a,b):1
        const x=Math.sign(u)*(Math.min(Math.abs(u),.72)+.28*a*round),y=Math.sign(v)*(Math.min(Math.abs(v),.72)+.28*b*round)
        p.setXYZ(i,x*width/2,y*length/2,
          drop+bow*(.6*u*u+.2*v*v)-.05*Math.max(0,-v-.72)**2*8-(drop?0:.001))
      }
    }
    const index=under.index.array
    for(let i=0;i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]]
    // Close the rim between both sides.
    const rim=[],a=plate.attributes.position,b=under.attributes.position,edge=[]
    for(let i=0;i<=14;i++)edge.push(i)
    for(let j=1;j<=12;j++)edge.push(j*15+14)
    for(let i=13;i>=0;i--)edge.push(12*15+i)
    for(let j=11;j>=1;j--)edge.push(j*15)
    const at=(p,i)=>[p.getX(i),p.getY(i),p.getZ(i)]
    edge.forEach((k,n)=>{
      const next=edge[(n+1)%edge.length]
      rim.push(...at(a,k),...at(a,next),...at(b,k),...at(b,k),...at(a,next),...at(b,next))
    })
    const band=new T.BufferGeometry()
    band.setAttribute('position',new T.Float32BufferAttribute(rim,3))
    band.setAttribute('uv',new T.Float32BufferAttribute(rim.length/3*2,2))
    band.setIndex([...Array(rim.length/3).keys()])
    plate.computeVertexNormals();under.computeVertexNormals();band.computeVertexNormals()
    const ribs=[]
    for(const x of [-.36,-.18,0,.18,.36])ribs.push(new T.BoxGeometry(.006,length*.8,.02).translate(x*width,0,-.02+bow*1.3*x*x))
    for(const y of [-.27,.02,.3])ribs.push(new T.BoxGeometry(width*.84,.006,.016).translate(0,y*length,-.016))
    for(const geo of [plate,under,band,...ribs])plastic.push(place(geo))
  }
  shell(.6,.47,.022,geo=>geo.rotateX(-Math.PI/2).translate(0,.386,.004))
  shell(.59,.3,.03,geo=>geo.rotateX(-.143).translate(0,.9,-.257))
  const tube=(a,b,radius)=>{
    const from=new T.Vector3(...a),to=new T.Vector3(...b),path=new T.LineCurve3(from,to)
    steel.push(new T.TubeGeometry(path,1,radius,12,false))
  }
  const bolt=(x,y,z)=>steel.push(new T.CylinderGeometry(.009,.009,.007,6).translate(x,y,z))
  for(const s of [-1,1]){
    const x=.315*s
    const bend=(points,radius)=>{
      const path=new T.CatmullRomCurve3(points.map(([y,z])=>new T.Vector3(x,y,z)))
      steel.push(new T.TubeGeometry(path,28,radius,12,false))
      const [y,z]=points.at(-1)
      rubber.push(new T.CylinderGeometry(radius*1.25,radius*1.42,.034,14).translate(x,y+.007,z))
    }
    bend([[.909,-.284],[.701,-.251],[.551,-.235],[.446,-.191],[.358,-.095],[.291,-.069],[.013,-.068]],.017)
    bend([[.341,-.175],[.339,.116],[.316,.182],[.236,.201],[.008,.201]],.014)
    tube([x,.34,.132],[x,.71,.132],.012)
    arms.push(new RoundedBoxGeometry(.058,.032,.43,3,.015).translate(x,.722,.026))
    // Steel plates join the pan to the frame.
    for(const z of [-.151,.139]){
      steel.push(new T.BoxGeometry(.05,.004,.045).translate(x*.83,.349,z))
      for(const dx of [-.013,.013])bolt(x*.83+dx,.345,z)
    }
  }
  tube([-.315,.071,-.068],[.315,.071,-.068],.011)
  tube([-.315,.221,-.068],[.315,.221,-.068],.011)
  for(const z of [-.151,.139])tube([-.315,.335,z],[.315,.335,z],.0125)
  return [
    [steel,{color:0xb4bdc4,emissive:0x1b2024,metalness:.72,roughness:.36}],
    [[...plastic,...arms],{color:0x3c4650,roughness:.52,side:T.DoubleSide}],
    [rubber,{color:0x17181a,roughness:.9}]
  ]
}

// Aluminium planks carry the feet of each row, on steel beams that run down
// the slope of the stand.
function decking(rows,width){
  const planks=[],beams=[]
  rows.forEach(([y,z],i)=>{
    for(const [dz,depth] of [[-.075,.1],[.195,.09],[.43,.045]]){
      planks.push(new T.BoxGeometry(width,.022,depth).translate(0,y-.026,z+dz))
      // Extruded planks have a web along the underside.
      planks.push(new T.BoxGeometry(width,.022,.005).translate(0,y-.047,z+dz))
    }
    // The lowest row hangs between its ends. A beam in the middle would cross
    // the replay's view of the cup.
    const lowest=i===rows.length-1
    for(const x of lowest?[-width/2+.05,width/2-.02]:[-width/2+.2,-.05,width/2-.3]){
      beams.push(new T.BoxGeometry(.035,.05,.72).translate(x,y-.083,z+.15))
      if(!i)continue
      const a=new T.Vector3(x,rows[i-1][0]-.14,rows[i-1][1]+.1),b=new T.Vector3(x,y-.14,z+.1)
      const beam=new T.BoxGeometry(.04,.07,a.distanceTo(b)+.05)
      beam.rotateX(Math.atan2(a.y-b.y,b.z-a.z)).translate(x,(a.y+b.y)/2,(a.z+b.z)/2)
      beams.push(beam)
    }
  })
  return [
    [planks,{color:0x9d959f,metalness:.2,roughness:.5}],
    [beams,{color:0x7c757e,metalness:.2,roughness:.55}]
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
    const geometry=mergeGeometries(parts.map(part=>part.index?part.toNonIndexed():part))
    for(const part of parts)part.dispose()
    const batch=new T.InstancedMesh(geometry,new T.MeshStandardMaterial(finish),fans.length)
    const pose=new T.Matrix4()
    fans.forEach(({x,y,z,yaw},i)=>batch.setMatrixAt(i,pose.makeRotationY(yaw*.41).setPosition(x,y,z)))
    batch.receiveShadow=batch.castShadow=true
    group.add(batch)
  }
  for(const [parts,finish] of decking([[1.176,.398],[.537,1.344],[.127,2.69]],6.4)){
    const deck=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial(finish))
    for(const part of parts)part.dispose()
    deck.receiveShadow=deck.castShadow=true
    group.add(deck)
  }
  group.position.copy(c.datum).add(new T.Vector3(1.12,2.23,-17.94))
  group.rotation.y=-.269
  group.visible=false
  scene.add(group)
  return group
}
