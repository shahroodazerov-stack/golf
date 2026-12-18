import * as T from 'three'

// For opaque, static, non-shadow-casting batches. Three asks for the
// frustum intersection before updating buffers, so the visible subset
// can use the original draw call and the original vertex normals.
function changedSubset(object,bounds,compact){
  const previous=new Uint8Array(bounds.length)
  const world=new T.Box3()
  let visible=0
  object.intersectsFrustum=frustum=>{
    let changed=false
    for(let i=0;i<bounds.length;i++){
      world.copy(bounds[i]).applyMatrix4(object.matrixWorld)
      const show=Number(frustum.intersectsBox(world))
      if(show!==previous[i]){
        previous[i]=show
        changed=true
      }
    }
    if(changed)visible=compact(previous)
    return visible>0
  }
}

function dirty(attribute,length){
  if(!length)return
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0,length)
  attribute.needsUpdate=true
}

export function cullInstances(mesh,padding=0){
  if(mesh.castShadow||mesh.count<6)return
  const geometry=mesh.geometry
  geometry.computeBoundingBox()
  mesh.computeBoundingSphere()
  const matrix=new T.Matrix4()
  const bounds=Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,matrix)
    return geometry.boundingBox.clone().applyMatrix4(matrix).expandByScalar(padding)
  })
  const data=[mesh.instanceMatrix,mesh.instanceColor,...Object.values(geometry.attributes)
    .filter(a=>a.isInstancedBufferAttribute)].filter(Boolean).map(attr=>{
      attr.setUsage(T.DynamicDrawUsage)
      return {attr,source:attr.array.slice(),size:attr.itemSize}
    })
  changedSubset(mesh,bounds,visible=>{
    let count=0
    for(let i=0;i<visible.length;i++){
      if(!visible[i])continue
      for(const {attr,source,size} of data){
        for(let j=0;j<size;j++)attr.array[count*size+j]=source[i*size+j]
      }
      count++
    }
    for(const {attr,size} of data)dirty(attr,count*size)
    return mesh.count=count
  })
}

// A terrain tile contains whole quads with shared edge vertices. Compute
// each bound from actual vertices, including the dogleg and any cliff.
export function cullGrid(mesh,cols,rows,side=32){
  const {index,attributes}=mesh.geometry
  index.setUsage(T.DynamicDrawUsage)
  const sections=[],bounds=[],point=new T.Vector3()
  for(let y=0;y<rows-1;y+=side){
    for(let x=0;x<cols-1;x+=side){
      const width=Math.min(side,cols-1-x),height=Math.min(side,rows-1-y)
      const indices=new index.array.constructor(width*height*6)
      const box=new T.Box3()
      for(let j=0;j<=height;j++){
        const start=(y+j)*cols+x
        for(let i=0;i<=width;i++){
          box.expandByPoint(point.fromBufferAttribute(attributes.position,start+i))
        }
        if(j===height)break
        const offset=6*((y+j)*(cols-1)+x)
        indices.set(index.array.subarray(offset,offset+width*6),j*width*6)
      }
      bounds.push(box.expandByScalar(.01))
      sections.push(indices)
    }
  }
  changedSubset(mesh,bounds,visible=>{
    let count=0
    for(let i=0;i<visible.length;i++){
      if(!visible[i])continue
      index.array.set(sections[i],count)
      count+=sections[i].length
    }
    mesh.geometry.setDrawRange(0,count)
    dirty(index,count)
    return count
  })
}
