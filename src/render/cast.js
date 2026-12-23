import * as T from 'three'
import {castFigure} from './castFigure.js'

// WebGL allows 16 attributes. The region of a vertex shares a byte with its
// first joint, in steps of this many. The fourth weight is what the others
// leave, so its place carries how thick hair grows at the vertex.
export const packing=17
const phone=8,cup=9,pack=10,lens=11

// What people carry, as pieces of their own that the shader hides from anybody
// without them. Things for the right hand are given where it hangs at rest.
function belongings({shoulderX,shoulderY,wristY,armZ,bind},{eyes,back}){
  const parts=[]
  const add=(region,bone,g)=>{
    const {position:p,normal:n}=g.attributes
    if(bind[bone])g.applyMatrix4(bind[bone].clone().invert())
    parts.push({region,bone,position:p,normal:n,index:Array.from(g.index.array)})
  }
  add(phone,4,new T.BoxGeometry(.076,.15,.014).translate(shoulderX-.052,wristY-.065,armZ+.019))
  // The thumb of a hand held forward points up, along the axis of the cup.
  add(cup,4,new T.CylinderGeometry(.043,.033,.13,9).rotateX(Math.PI/2).translate(shoulderX-.06,wristY-.092,armZ+.012))
  const bag=new T.BoxGeometry(.29,.43,.15,4,4,1),{position}=bag.attributes
  for(let i=0;i<position.count;i++){
    // A soft bag bulges, and its pocket hangs at the bottom.
    const x=position.getX(i)/.145,y=position.getY(i)/.215,z=position.getZ(i)/.075
    const round=1-.16*(x*x*y*y+y*y*z*z+x*x*z*z),low=Math.max(0,-y)*(1-x*x*.6)
    position.setXYZ(i,.145*x*round*(1-.1*Math.max(0,y)),.215*y*round,.075*z*round*(z<0?1+.5*low:1)-(z<0?.025*(1-x*x)*(1-y*y):0))
  }
  bag.computeVertexNormals()
  add(pack,0,bag.translate(0,shoulderY-.215,back-.058))
  for(const s of [1,-1])add(lens,1,new T.CylinderGeometry(.021,.027,.115,7).rotateX(-Math.PI/2).translate(s*.033,eyes[0],eyes[1]+.055))
  add(lens,1,new T.BoxGeometry(.05,.022,.05).translate(0,eyes[0],eyes[1]+.045))
  return parts
}

// Ten dressed people in three levels of detail. See `tools/offline/cast.py`.
export function readCast(buffer){
  const length=new DataView(buffer).getUint32(0,true)
  const file=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)))
  const {span,stride,vertices,indices}=file,start=4+length
  const data=new DataView(buffer,start,vertices*stride),order=new Uint16Array(buffer,start+vertices*stride,indices)
  // Measure where the glasses sit and how far the back of the shirt goes.
  function carried(figure,joints,level){
    let front=-1,back=1,sum=0,lenses=0
    for(let i=0;i<level.vertices;i++){
      const o=(level.vertex+i)*stride,[x,y,z]=[0,2,4].map(k=>data.getInt16(o+k,true)/32767*span),region=data.getInt16(o+6,true)
      if(region===7&&z>joints.skull[2]+.06){front=Math.max(front,z);sum+=y;lenses++}
      if(region===1&&Math.abs(x)<.12&&Math.abs(y-joints.shoulder[1]+.2)<.16)back=Math.min(back,z)
    }
    const extras=belongings(figure,{eyes:lenses?[sum/lenses,front]:[joints.skull[1]+.04,joints.skull[2]+.12],back})
    return {extras,count:extras.reduce((n,e)=>n+e.position.count,0)}
  }
  const people=file.cast.map(({name,woman,joints,levels})=>{
    const figure=castFigure(joints),{extras,count}=carried(figure,joints,levels[0])
    let band=9
    const geometries=levels.map((level,tier)=>{
      const own=level.vertices,n=own+(tier<2?count:0),position=new Float32Array(n*3),normal=new Int8Array(n*4),uv=new Uint16Array(n*2)
      const joint=new Uint8Array(n*4),grip=new Uint8Array(n*4)
      for(let i=0;i<own;i++){
        const o=(level.vertex+i)*stride
        for(let k=0;k<3;k++){
          position[i*3+k]=data.getInt16(o+2*k,true)/32767*span
          normal[i*4+k]=data.getInt8(o+12+k)
        }
        const region=data.getInt16(o+6,true)
        // The lowest edge of the cap above the nape.
        if(region===5 && position[i*3+2]<joints.neck[2])band=Math.min(band,position[i*3+1])
        for(let k=0;k<2;k++)uv[i*2+k]=data.getUint16(o+8+2*k,true)
        for(let k=0;k<4;k++){
          joint[i*4+k]=data.getUint8(o+16+k)+(k?0:region*packing)
          grip[i*4+k]=k<3?data.getUint8(o+20+k):data.getInt8(o+15)*2
        }
      }
      const faces=Array.from(order.subarray(level.index,level.index+level.indices))
      let at=own
      for(const {region,bone,position:p,normal:q,index} of tier<2?extras:[]){
        for(const i of index)faces.push(at+i)
        for(let i=0;i<p.count;i++,at++){
          position.set([p.getX(i),p.getY(i),p.getZ(i)],at*3)
          normal.set([q.getX(i)*127,q.getY(i)*127,q.getZ(i)*127],at*4)
          joint[at*4]=region*packing+bone
          grip[at*4]=255
        }
      }
      const g=new T.BufferGeometry(),add=(key,array,size,unit)=>g.setAttribute(key,new T.BufferAttribute(array,size,unit))
      add('position',position,3);add('normal',normal,4,true);add('uv',uv,2,true)
      add('joints',joint,4);add('grip',grip,4,true)
      g.setIndex(new T.BufferAttribute(Uint16Array.from(faces),1))
      return g
    })
    return {name,woman,joints,geometries,figure,
      // Last, where the ribbon of a ticket goes under the collar.
      head:new T.Vector4(band,joints.neck[2],joints.skull[2],name==='shirt'?.05:.095)}
  })
  return {people,faces:file.faces}
}
