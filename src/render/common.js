import * as T from 'three'
import { built } from './built.js'

const loader = new T.TextureLoader()
const assets = new Map()
export function texture(name, srgb=true, wrap=true) {
  if (!assets.has(name)) {
    const t=loader.load(import.meta.env.BASE_URL+'assets/'+name)
    if(srgb)t.colorSpace=T.SRGBColorSpace
    if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=4
    assets.set(name,t)
  }
  return assets.get(name)
}

export function mesh(parent, geo, material, x=0,y=0,z=0, shadows=true) {
  const obj=new T.Mesh(geo,typeof material==='object' ? material : built(new T.MeshStandardMaterial({color:material})))
  obj.position.set(x,y,z)
  obj.castShadow=shadows
  obj.receiveShadow=true
  parent.add(obj)
  return obj
}
export function box(parent, mat, x,y,z, w,h,d) {
  return mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z)
}
export function disposeScene(root) {
  const materials=new Set(), geometries=new Set()
  root.traverse(obj=>{
    if(obj.geometry)geometries.add(obj.geometry)
    if(obj.material)materials.add(obj.material)
    if(obj.isInstancedMesh)obj.dispose()
    if(obj.shadow)obj.shadow.dispose()
  })
  for(const mat of materials){
    if(mat.map?.isCanvasTexture)mat.map.dispose()
    mat.dispose()
  }
  for(const geo of geometries)geo.dispose()
  root.clear()
}
