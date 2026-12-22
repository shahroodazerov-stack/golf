import * as T from 'three'

// A 360-line replay frame is the common reference across pixel ratios.
// A standard spectator is about 1.8 metres tall. Every pore and finger is
// worth drawing only when that figure fills a sixth of the frame.
const portraitHeight=60
export const portraitLimit=44
// People shorter than this many lines of such a frame need no more than the
// next plainer figure. Weaker machines change over sooner.
export const plainer=[21,12]
export const crowdDetail={scale:1}
export const crowdScale={low:1.7,medium:1.25,high:1,ultra:.75}

export function instanced(mesh){
  return [mesh.instanceMatrix,mesh.instanceColor,
    ...Object.values(mesh.geometry.attributes).filter(a=>a.isInstancedBufferAttribute)]
}
function mark(attribute,count){
  if(!count)return
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,count*attribute.itemSize)
  attribute.needsUpdate=true
}

// Three updates this LOD before traversing its children and before
// rendering shadow maps. Each person belongs to at most one draw and is
// posed exactly once, with the same wardrobe and timing in every tier.
// `base` holds everybody as the plainest figure. `who` gives the character
// of each person, and `figures` the meshes of each character, finest first.
export function galleryLOD(base,who,figures){
  const group=new T.LOD()
  const count=base.count
  const sources=instanced(base).map(a=>a.array.slice())
  const meshes=[base],first=figures.map(levels=>meshes.push(...levels)-levels.length)
  const destinations=meshes.map(instanced)
  group.add(...meshes)
  base.geometry.computeBoundingBox()
  base.computeBoundingSphere()
  const matrix=new T.Matrix4()
  const bounds=Array.from({length:count},(_,i)=>{
    base.getMatrixAt(i,matrix)
    return base.geometry.boundingBox.clone().applyMatrix4(matrix).expandByScalar(.59)
  })
  for(const mesh of meshes){
    mesh.boundingSphere=base.boundingSphere.clone()
    mesh.boundingSphere.radius+=.59
    for(const a of instanced(mesh))a.setUsage(T.DynamicDrawUsage)
  }
  const hidden=255,previous=new Uint8Array(count).fill(254),choice=new Uint8Array(count)
  const pixels=new Float32Array(count),candidates=[]
  const modelView=new T.Matrix4(),clip=new T.Matrix4(),frustum=new T.Frustum()
  const compare=(i,j)=>pixels[j]-pixels[i]
  group.update=camera=>{
    modelView.multiplyMatrices(camera.matrixWorldInverse,group.matrixWorld)
    clip.multiplyMatrices(camera.projectionMatrix,modelView)
    frustum.setFromProjectionMatrix(clip)
    const focal=180*camera.projectionMatrix.elements[5]
    const view=modelView.elements,actors=sources[0]
    candidates.length=0
    for(let i=0;i<count;i++){
      if(!frustum.intersectsBox(bounds[i])){
        // An out-of-view spectator may still cast a shadow on the green.
        choice[i]=base.castShadow?first[who[i]]+2:hidden
        continue
      }
      const a=i*16
      const depth=-(view[2]*actors[a+12]+view[6]*(actors[a+13]+.91)+view[10]*actors[a+14]+view[14])
      pixels[i]=1.8*actors[a+5]*focal/(camera.isPerspectiveCamera?Math.max(.05,depth):1)
      const size=pixels[i]/crowdDetail.scale
      choice[i]=size<plainer[1]?0:first[who[i]]+(size<plainer[0]?2:1)
      if(size>=portraitHeight)candidates.push(i)
    }
    if(candidates.length>portraitLimit)candidates.sort(compare)
    for(let i=0;i<Math.min(portraitLimit,candidates.length);i++)choice[candidates[i]]=first[who[candidates[i]]]
    let changed=false
    for(let i=0;i<count;i++)if(choice[i]!==previous[i]){changed=true;break}
    if(!changed)return
    previous.set(choice)
    for(const mesh of meshes)mesh.count=0
    for(let i=0;i<count;i++){
      const index=choice[i]
      if(index===hidden)continue
      const out=destinations[index],dst=meshes[index].count++
      for(let k=0;k<out.length;k++){
        const attr=out[k],size=attr.itemSize
        for(let j=0;j<size;j++)attr.array[dst*size+j]=sources[k][i*size+j]
      }
    }
    for(let i=0;i<meshes.length;i++){
      const mesh=meshes[i]
      mesh.visible=mesh.count>0
      for(const attr of destinations[i])mark(attr,mesh.count)
    }
  }
  return group
}
