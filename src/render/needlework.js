import * as T from 'three'

// A rectangular piece of cloth. Keep its two axes in UV even when the
// edges are curved so welts and topstitching follow the cut of the piece.
export function panel(cols,rows,point,reverse=false){
  const xyz=[],uv=[],color=[],index=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows
    const [x,y,z,r=1,g=r,b=r]=point(u,v)
    xyz.push(x,y,z)
    uv.push(u,v)
    color.push(r,g,b)
    if(i&&j){
      const d=j*(cols+1)+i,c=d-1,b=d-cols-1,a=b-1
      if(reverse)index.push(a,c,b,b,c,d)
      else index.push(a,b,c,b,d,c)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Materials are evaluated in bind space. That keeps the embroidery and the
// surface grain attached to the skin and cloth as the bones move.
export function surface(material,id,pattern,finish='',functions='',relief=''){
  material.customProgramCacheKey=()=>id
  material.onBeforeCompile=shader=>{
    const varyings='varying vec3 rest;\nvarying vec2 cut;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrest=position; cut=uv;')
    shader.fragmentShader=varyings+functions+'\n'+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+pattern)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief)
      .replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>')
  }
  return material
}

// The small white motif is part of the fabric surface. The stitches follow
// a pair of arcs and remain attached even at the edge of the silhouette.
export const thread=`
  float embroidery(vec2 p){
    float x=p.x,y=p.y;
    float arc=.42*cos(3.9*x-.42)+.105;
    float hem=abs(y-arc);
    float line=min(hem,abs(y-arc+.39));
    float fringe=max(1.-abs(x),0.);
    float width=clamp(.13+fringe*.13,.13,.23);
    float ink=1.-smoothstep(.01,width,line);
    vec2 stitch=vec2(fract(5.*x-.27*y+.5)-.5,abs(y-arc+.17));
    float bar=1.-smoothstep(.12,.34,abs(stitch.x));
    ink=max(ink,bar*step(-.29,x)*step(x,.78)*(1.-smoothstep(.32,.6,stitch.y)));
    return ink*smoothstep(0.,.18,fringe);
  }
`
