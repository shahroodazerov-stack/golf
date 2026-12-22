import * as T from 'three'
import { built } from './built.js'

// A batch of static, opaque structures in flat paint and stucco.
// Stations go down the hole, while each building has its own local axes.
export function facadeBatch(scene,c){
  const positions=[],colors=[],faces=[]
  function building(x,station,angle){
    const y=c.height(x,-station)
    const cs=Math.cos(angle),sn=Math.sin(angle)
    function triangle(rgb,a,b,e,uv=[0,0,1,0,.5,1]){
      faces.push(...uv)
      const color=new T.Color(rgb)
      for(const [dx,dy,dz] of [a,b,e]){
        positions.push(x+cs*dx-sn*dz,y+dy,-station+cs*dz+sn*dx)
        colors.push(color.r,color.g,color.b)
      }
    }
    function plane(rgb,a,b,e,f){
      triangle(rgb,a,b,e,[0,0,1,0,1,1])
      triangle(rgb,e,f,a,[1,1,0,1,0,0])
    }
    function block(x,z,bottom,top,width,depth,front,side,cap=side){
      const l=x-width/2,r=x+width/2,f=z+depth/2,b=z-depth/2
      const a=[l,top,f],p=[r,top,f],q=[r,top,b],s=[l,top,b]
      plane(front,[l,bottom,f],[r,bottom,f],p,a)
      plane(side,[r,bottom,f],[r,bottom,b],q,p)
      plane(side,[r,bottom,b],[l,bottom,b],s,q)
      plane(side,[l,bottom,b],[l,bottom,f],a,s)
      plane(cap,a,p,q,s)
    }
    return {y,plane,triangle,block}
  }

  function finish(){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(faces,2))
    geometry.computeVertexNormals()
    const material=built(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}),'MIXED')
    const houses=new T.Mesh(geometry,material)
    houses.receiveShadow=true
    scene.add(houses)
  }
  return {building,finish}
}
