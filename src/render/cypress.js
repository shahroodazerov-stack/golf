import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from '../game/course.js'
import { texture,mesh } from './common.js'

// Branch whorls, a windward fork and irregular flattened pads of foliage.
// The trunk tapers along the growth path. Sprigs are placed around each
// secondary branch with lighter and denser tips on the upper surface.
export function cypress(scene,x,y,z,height,spread,seed,lean=0){
  const rng=random(seed),wood=[],leaves=[],up=new T.Vector3(0,1,0)
  const v=(x,y,z)=>new T.Vector3(x,y,z)
  const dummy=new T.Object3D()
  const stem=t=>v(x+height*(lean*t+.016*Math.sin(t*5)),y+height*t,z+height*.016*Math.sin(t*9))
  function branch(a,b,r0,r1){
    const direction=b.clone().sub(a)
    const tube=new T.CylinderGeometry(r1,r0,direction.length()+r0*.7,7)
    tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,direction.normalize()))
    tube.translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5)
    wood.push(tube)
  }
  function pad(center,extent,light){
    for(let j=0;j<33;j++){
      const angle=rng()*Math.PI*2,pitch=rng()*2-1
      const radius=(.32+.71*rng())*extent*Math.sqrt(1-pitch*pitch)
      const length=extent*(.67+.51*rng())
      dummy.position.copy(center).add(v(Math.cos(angle)*radius,.237*pitch*extent,Math.sin(angle)*radius))
      dummy.rotation.set(.47+1.21*rng(),angle,1.8*rng()-.9,'YXZ')
      dummy.scale.set(length*1.21,length*.68,1)
      dummy.updateMatrix()
      leaves.push([dummy.matrix.clone(),light*(.62+.49*pitch+.47*rng())])
    }
  }
  let previous=stem(-.027)
  for(let j=1;j<=17;j++){
    const t=j/18,next=stem(t)
    branch(previous,next,height*(.018-.015*(t-.055)),height*(.018-.015*t))
    previous=next
  }
  for(let j=0;j<48;j++){
    const t=.21+.74*(j+rng())/48
    const fork=j===0
    const angle=2.399*j+.73*rng()
    const axis=v(Math.cos(angle),0,Math.sin(angle))
    const side=v(-axis.z,0,axis.x)
    const reach=spread*(.31+.18*rng())*(1-.61*Math.max(0,(t-.66)*3))
    const root=stem(t),knee=root.clone().addScaledVector(axis,reach*.56)
    knee.y+=height*(fork?.26:.068*rng())
    const tip=knee.clone().addScaledVector(axis,reach*.44)
    tip.y+=height*(fork?.16:.026+rng()*.035)
    const width=height*(fork?.012:.0052*(1.17-t))
    branch(root,knee,width,width*.65)
    branch(knee,tip,width*.65,width*.22)
    if(j<4&&!fork)continue
    for(const s of [-1,0,1]){
      const point=tip.clone().lerp(knee,.64*Math.abs(s)).addScaledVector(side,reach*.21*s)
      point.y+=height*.018*rng()
      if(s)branch(knee,point,width*.42,width*.18)
      pad(point,spread*(.075+.044*rng()),.26+.63*t+.27*axis.x)
    }
  }
  const trunk=mesh(scene,mergeGeometries(wood),new T.MeshLambertMaterial({map:texture('bark.webp'),color:0xe3e1d0}))
  trunk.receiveShadow=true
  for(const part of wood)part.dispose()
  const mat=new T.MeshLambertMaterial({map:texture('oak.webp',true,false),side:T.DoubleSide,alphaTest:.31})
  mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <defaultnormal_vertex>',`
      #include <defaultnormal_vertex>
      transformedNormal=mat3(viewMatrix)*normalize(vec3(.39,.85,-.27)+.48*mat3(instanceMatrix)*objectNormal);
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  const crown=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,leaves.length)
  const shade=new T.Color()
  leaves.forEach(([matrix,l],i)=>{
    crown.setMatrixAt(i,matrix)
    crown.setColorAt(i,shade.setRGB(.49*l,.51*l,.38*l))
  })
  crown.castShadow=crown.receiveShadow=true
  scene.add(crown)
}
