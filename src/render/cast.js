import * as T from 'three'
import {castFigure} from './castFigure.js'

// WebGL allows 16 attributes. The region of a vertex shares a byte with its
// first joint, in steps of this many.
export const packing=20
const phone=8

// Ten dressed people in three levels of detail. See `tools/offline/cast.py`.
// A telephone in the right hand, given where the hand hangs at rest.
function telephone(figure){
  const g=new T.BoxGeometry(.094,.15,.018).translate(figure.shoulderX-.052,figure.wristY-.065,figure.armZ+.019)
  return g.applyMatrix4(figure.bind[4].clone().invert())
}

export function readCast(buffer){
  const length=new DataView(buffer).getUint32(0,true)
  const file=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)))
  const {span,stride,vertices,indices}=file,start=4+length
  const data=new DataView(buffer,start,vertices*stride),order=new Uint16Array(buffer,start+vertices*stride,indices)
  const people=file.cast.map(({name,woman,joints,levels})=>{
    const figure=castFigure(joints),extra=telephone(figure)
    let band=9
    const geometries=levels.map((level,tier)=>{
      const own=level.vertices,n=own+(tier<2?extra.attributes.position.count:0),position=new Float32Array(n*3),normal=new Int8Array(n*4),uv=new Uint16Array(n*2)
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
          grip[i*4+k]=data.getUint8(o+20+k)
        }
      }
      for(let i=own;i<n;i++){
        const {position:p,normal:q}=extra.attributes
        position.set([p.getX(i-own),p.getY(i-own),p.getZ(i-own)],i*3)
        normal.set([q.getX(i-own)*127,q.getY(i-own)*127,q.getZ(i-own)*127],i*4)
        joint[i*4]=phone*packing+4
        grip[i*4]=255
      }
      const faces=order.slice(level.index,level.index+level.indices)
      const g=new T.BufferGeometry(),add=(key,array,size,unit)=>g.setAttribute(key,new T.BufferAttribute(array,size,unit))
      add('position',position,3);add('normal',normal,4,true);add('uv',uv,2,true)
      add('joints',joint,4);add('grip',grip,4,true)
      g.setIndex(new T.BufferAttribute(n>own?Uint16Array.from([...faces,...Array.from(extra.index.array,i=>i+own)]):faces,1))
      return g
    })
    return {name,woman,joints,geometries,figure,head:new T.Vector4(band,joints.neck[2],joints.skull[2],0)}
  })
  return {people,faces:file.faces}
}
