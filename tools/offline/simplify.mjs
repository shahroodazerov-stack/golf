// node simplify.mjs <vertices.f32x8> <indices.u32> <target triangles> <out> [largest error]
// With an error limit the surface is never torn to reach the target.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const require=createRequire(resolve('package.json'))
const {MeshoptSimplifier:simplifier}=await import(require.resolve('meshoptimizer/simplifier'))
await simplifier.ready
const [,,vertices,indices,target,out,limit]=process.argv
const array=(path,Kind)=>{const b=readFileSync(path);return new Kind(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))}
const v=array(vertices,Float32Array),index=array(indices,Uint32Array)
const positions=new Float32Array(v.length/8*3)
for(let i=0;i<v.length/8;i++)positions.set(v.subarray(i*8,i*8+3),i*3)
// Weld by position first. Otherwise every seam holds the twigs open.
const seen=new Map(),weld=new Uint32Array(v.length/8)
for(let i=0;i<weld.length;i++){
  const k=[0,1,2].map(j=>Math.round(positions[i*3+j]*4e4)).join()
  if(!seen.has(k))seen.set(k,i)
  weld[i]=seen.get(k)
}
let lod=index.map(i=>weld[i])
const goal=target*3
;[lod]=simplifier.simplify(lod,positions,3,goal,+(limit??.02),['Prune'])
if(!limit&&lod.length>goal*1.1)[lod]=simplifier.simplifySloppy(lod,positions,3,null,goal,.05)
const used=[...new Set(lod)],map=new Map(used.map((i,j)=>[i,j]))
const o=new Uint32Array(2+used.length*8+lod.length),f=new Float32Array(o.buffer)
o[0]=used.length;o[1]=lod.length/3
used.forEach((i,j)=>f.set(v.subarray(i*8,i*8+8),2+j*8))
lod.forEach((i,j)=>{o[2+used.length*8+j]=map.get(i)})
writeFileSync(out,o)
