import * as T from 'three'
import { random } from '../game/course.js'
import { mesh, texture } from './common.js'

export function coast(scene,c,model){
  if(!c.coast)return
  const rng=random(332*c.number)
  const mat=texture('outcrop.webp')
  mat.flipY=false
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(model.v,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(model.uv,2))
  geo.setIndex(model.f)
  geo.computeVertexNormals()
  const stones=new T.MeshStandardMaterial({map:mat,roughness:.78})
  const transforms=[]
  const obj=new T.Object3D()
  const reef=(x,d,w,h,angle)=>{
    obj.position.set(x,c.sea-.32,-d)
    obj.scale.set(w,h,w)
    obj.rotation.y=angle
    obj.updateMatrix()
    transforms.push(obj.matrix.clone())
  }
  for(let side of c.coast===2?[-1,1]:[c.coast]){
    for(let d=0;d<c.length+10;d+=23+rng()*17){
      let x=c.center(d)
      for(let k=0;k<130&&c.shore(x,d)>-9;k++)x+=side
      reef(x+side*rng()*6,d,.32+rng()*.27,.5+rng()*.83,1.55+rng()*.41)
    }
  }
  if(c.coast===2){
    for(let j=0;j<6;j++)reef(c.turn+60*rng()-30,c.length+35+rng()*15,.36+rng()*.24,.44+rng()*.65,rng()*2)
  }
  const outcrops=new T.InstancedMesh(geo,stones,transforms.length)
  transforms.forEach((m,i)=>outcrops.setMatrixAt(i,m))
  scene.add(outcrops)
  // Far headland around Monterey Bay. Fade to the atmospheric horizon.
  const land=new T.PlaneGeometry(3100,360,260,18)
  land.rotateX(-Math.PI/2)
  const p=land.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    const y=Math.max(0,1-Math.abs(z)/170)*(28+Math.sin(x*.022)*5+Math.cos(x*.006)*17+3*rng())
    p.setY(i,y-5)
  }
  land.computeVertexNormals()
  const headland=mesh(scene,land,new T.MeshLambertMaterial({color:0x314329}),0,c.sea,-c.length-800,false)
  headland.rotation.y=c.coast===2?.12:-.24*c.coast
}
