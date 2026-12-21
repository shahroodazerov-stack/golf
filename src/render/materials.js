import * as T from 'three'
import { texture } from './common.js'

// Scanned materials travel as three grey panels (tools/offline/materials.py).
// Rebuild each as one tiling texture: slope across, slope up, albedo ratio.
const stock=new Map()
const blank=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1)
blank.needsUpdate=true

export function material(name){
  if(!stock.has(name))stock.set(name,{value:blank,source:typeof document==='undefined'?null:texture('mat-'+name+'.webp',false)})
  return stock.get(name)
}

let quad,camera
export function prepareMaterials(renderer){
  for(const entry of stock.values()){
    if(entry.value!==blank||!entry.source?.image?.width)continue
    if(!quad){
      camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
      quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        uniforms:{panels:{value:null}},depthTest:false,depthWrite:false,
        vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:/* glsl */`
          uniform sampler2D panels;
          void main(){
            ivec2 at=ivec2(gl_FragCoord.xy);
            int n=textureSize(panels,0).y;
            gl_FragColor=vec4(texelFetch(panels,at,0).r,texelFetch(panels,at+ivec2(n,0),0).r,texelFetch(panels,at+ivec2(2*n,0),0).r,1.);
          }`
      }))
      quad.frustumCulled=false
    }
    const n=entry.source.image.height
    const target=new T.WebGLRenderTarget(n,n,{
      depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
      wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,anisotropy:8
    })
    entry.source.generateMipmaps=false
    entry.source.minFilter=T.LinearFilter
    quad.material.uniforms.panels.value=entry.source
    const output=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(target)
    renderer.render(quad,camera)
    renderer.setRenderTarget(output)
    renderer.shadowMap.autoUpdate=shadows
    entry.value=target.texture
    entry.source.dispose()
  }
}
