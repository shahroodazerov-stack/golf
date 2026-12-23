// node tools/offline/cast.mjs WORK OUT
// The second half of `cast.py`: three detail levels per person, packed to
// 24 bytes a vertex. Run it from a folder with `meshoptimizer` installed.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
const require=createRequire(resolve('package.json'))
const {MeshoptSimplifier:simplifier}=await import(require.resolve('meshoptimizer/simplifier'))
await simplifier.ready
const [,,work,out]=process.argv
const raw=readFileSync(join(work,'cast-full.bin')),{people,faces}=JSON.parse(readFileSync(join(work,'cast-full.json')))
const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)
const width=17,levels=3,span=2.2
const vertices=[],indices=[],cast=[]
let vertexCount=0

for(const person of people){
  const entry={name:person.name,woman:person.woman,joints:person.joints,levels:[]}
  for(let level=0;level<levels;level++){
    const first={vertex:vertexCount,index:indices.length},parts={}
    for(const part of person.parts){
      if(!part.budget[level])continue
      const v=new Float32Array(buffer,part.at,part.vertices*width)
      const source=new Uint32Array(buffer,part.at+part.vertices*width*4,part.indices)
      const points=new Float32Array(part.vertices*3),extra=new Float32Array(part.vertices*5)
      for(let i=0;i<part.vertices;i++){
        points.set(v.subarray(i*width,i*width+3),i*3)
        extra.set(v.subarray(i*width+3,i*width+8),i*5)
      }
      // Magnify the eyes and lips while triangles are being chosen, so that
      // more of them stay where people look.
      for(let i=0;i<part.vertices;i++)for(const c of part.focus){
        const d=[0,1,2].map(k=>v[i*width+k]-c[k]),near=1.7*Math.exp(-(d[0]**2+d[1]**2+d[2]**2)/.0011)
        for(let k=0;k<3;k++)points[i*3+k]+=d[k]*near
      }
      const target=Math.min(part.indices,part.budget[level]*3)
      let [index]=simplifier.simplifyWithAttributes(source,points,3,extra,5,
        [.25,.25,.25,.9,.9],null,target,1,['Prune'])
      if(index.length>target*1.25)[index]=simplifier.simplifySloppy(source,points,3,null,target,1)
      const map=new Map()
      for(const k of index){
        if(!map.has(k)){
          map.set(k,vertexCount++)
          vertices.push({v:v.subarray(k*width,k*width+width),region:part.region})
        }
        indices.push(map.get(k)-first.vertex)
      }
      parts[part.name]=(parts[part.name]??0)+index.length/3
    }
    entry.levels.push({vertex:first.vertex,vertices:vertexCount-first.vertex,index:first.index,indices:indices.length-first.index})
    console.log(person.name,level,entry.levels[level].indices/3,'triangles',entry.levels[level].vertices,'vertices',level===0?JSON.stringify(parts):'')
  }
  cast.push(entry)
}
// position 3×i16 and region, uv 2×u16, normal 4×i8, joints 4×u8, weights 4×u8
const stride=24,data=new DataView(new ArrayBuffer(vertices.length*stride))
vertices.forEach(({v,region},i)=>{
  const o=i*stride
  for(let k=0;k<3;k++)data.setInt16(o+k*2,Math.round(Math.max(-1,Math.min(1,v[k]/span))*32767),true)
  data.setInt16(o+6,region,true)
  for(let k=0;k<2;k++)data.setUint16(o+8+k*2,Math.round(Math.max(0,Math.min(1,v[6+k]))*65535),true)
  for(let k=0;k<3;k++)data.setInt8(o+12+k,Math.round(v[3+k]*127))
  // Skin away from the hair has none, and everything that is not skin has all.
  data.setInt8(o+15,Math.round(v[16]*127))
  let left=255
  for(let k=3;k>=0;k--){
    const w=k?Math.round(v[12+k]*255):left
    left-=w
    data.setUint8(o+16+k,v[8+k])
    data.setUint8(o+20+k,w)
  }
})
const header=Buffer.from(JSON.stringify({span,stride,vertices:vertices.length,indices:indices.length,faces,cast}))
const pad=Buffer.alloc((4-(header.length+4)%4)%4,32),size=Buffer.alloc(4)
size.writeUInt32LE(header.length+pad.length)
writeFileSync(join(out,'cast.bin'),Buffer.concat([size,header,pad,Buffer.from(data.buffer),Buffer.from(new Uint16Array(indices).buffer)]))
console.log(vertices.length,'vertices',indices.length/3,'triangles')
