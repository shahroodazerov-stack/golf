import * as T from 'three'
import { texture } from './common.js'

// Draw a stand of eight baked tree varieties in one pass. Each instance
// carries its own world position, physical size, atlas tile and exposure.
export function treeAtlas(scene,trees,uniforms,vertexShader,hazeColour){
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:`
      uniform vec3 hazeColour;
      uniform sampler2D atlas;
      varying vec2 st, tileOrigin;
      varying vec3 tint;
      varying float haze;
      void main(){
        vec4 sampleTree=texture2D(atlas,(tileOrigin+st)*vec2(.25,.5),-.81);
        vec2 edge=min(st,1.-st);
        if(sampleTree.a*smoothstep(.0,.046,min(edge.x,edge.y))<.33)discard;
        vec3 leaf=sampleTree.rgb*tint+vec3(.001,.004,.003);
        vec3 color=mix(leaf,hazeColour,haze);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`})
  material.uniforms.hazeColour={value:hazeColour}
  const geometry=new T.PlaneGeometry(1,1)
  const tile=new Float32Array(trees.length*2)
  material.uniforms.atlas={value:texture('woods.webp',true,false)}
  const stand=new T.InstancedMesh(geometry,material,trees.length)
  const matrix=new T.Matrix4(),tint=new T.Color()
  trees.forEach(({x,d,y,h,w,tile:id,light},i)=>{
    matrix.makeScale(1.18*w,1.1*h,1).setPosition(x,y+.473*h,-d)
    stand.setMatrixAt(i,matrix)
    stand.setColorAt(i,tint.setRGB(1.055*light,1.086*light,1.12*light))
    tile[2*i]=id%4
    tile[2*i+1]=Math.floor(id/4)
  })
  geometry.setAttribute('tile',new T.InstancedBufferAttribute(tile,2))
  scene.add(stand)
}
