import * as T from 'three'
import { random } from '../game/course.js'
import { texture } from './common.js'
import { material as scan } from './materials.js'

// Smooth value noise with four octaves, about -1 to 1.
export function fractal(x,y,seed=0){
  const cell=(i,j)=>{
    const v=Math.sin(i*127.1+j*311.7+seed*17.3)*43758.5453
    return (v-Math.floor(v))*2-1
  }
  let sum=0,gain=.55
  for(let k=0;k<4;k++){
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
    const a=u*u*(3-2*u),b=v*v*(3-2*v)
    sum+=gain*((cell(i,j)*(1-a)+cell(i+1,j)*a)*(1-b)+(cell(i,j+1)*(1-a)+cell(i+1,j+1)*a)*b)
    x=x*2.03+7.1
    y=y*2.03+3.7
    gain*=.5
  }
  return sum
}

// Rocks along the tide. A scanned face is projected from three sides in
// world space, so every block shows the same grain at its own scale.
export function boulder(seed,detail=2){
  const rand=random(seed),geometry=new T.IcosahedronGeometry(1,detail)
  const position=geometry.attributes.position,p=new T.Vector3()
  // Break the ball along a dozen random joints, then roughen what is left.
  const joints=Array.from({length:13},()=>{
    const n=new T.Vector3(rand()*2-1,rand()*2-1,rand()*2-1).normalize()
    return [n,.62+.27*rand()]
  })
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).normalize()
    let r=1
    for(const [n,cut] of joints){
      const along=p.dot(n)
      if(along>0)r=Math.min(r,cut/along)
    }
    r*=1+.035*Math.sin(p.x*9+seed)*Math.sin(p.y*8.1)*Math.sin(p.z*7.3+1.7)
    position.setXYZ(i,p.x*r,p.y*r,p.z*r)
  }
  geometry.computeVertexNormals()
  return geometry
}

export const triplanar=/* glsl */`
  // The scan has strands that run up the face. The last number says how
  // much of them to keep.
  vec4 stoneFace(sampler2D map,vec3 at,vec3 up,float strands){
    vec3 w=pow(abs(up),vec3(4.));
    w/=w.x+w.y+w.z;
    vec3 x=texture2D(map,at.zy).rgb,y=texture2D(map,at.xz).rgb,z=texture2D(map,at.xy).rgb;
    vec3 value=vec3(x.b,y.b,z.b);
    x.xy=x.xy*2.-1.;y.xy=y.xy*2.-1.;z.xy=z.xy*2.-1.;
    x.x*=strands;y.x*=strands;z.x*=strands;
    return vec4(y.x*w.y+z.x*w.z,x.y*w.x+z.y*w.z,x.x*w.x+y.y*w.y,4.*dot(value*value,w));
  }
  vec4 stoneFace(sampler2D map,vec3 at,vec3 up){return stoneFace(map,at,up,1.);}
`

// Give any lit material the grain of the scan and a dark, shining band
// between the tides.
export function weathered(material,sea,{scale=.55,grain=1,relief=1.1,key=''}={}){
  material.customProgramCacheKey=()=>'stone'+key+scale+grain+relief
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{stoneMap:scan('stone'),tide:{value:sea}})
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStone;varying vec3 vFace;')
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec4 stoneAt=vec4(transformed,1.);
        vec3 stoneUp=objectNormal;
        #ifdef USE_INSTANCING
          stoneAt=instanceMatrix*stoneAt;
          stoneUp=mat3(instanceMatrix)*stoneUp;
        #endif
        vStone=(modelMatrix*stoneAt).xyz;
        vFace=mat3(modelMatrix)*stoneUp;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vStone;varying vec3 vFace;
      uniform sampler2D stoneMap;
      uniform float tide;
      ${triplanar}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 faceUp=normalize(vFace);
        vec4 face=stoneFace(stoneMap,vStone*${scale.toFixed(3)},faceUp);
        float coarse=stoneFace(stoneMap,vStone*${(scale*.19).toFixed(3)}+.4,faceUp).w;
        float splash=vStone.y-tide+.5*(coarse-1.);
        float wet=1.-smoothstep(.35,1.5,splash);
        diffuseColor.rgb*=mix(1.,face.w*mix(1.,coarse,.6),${grain.toFixed(2)});
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.4,.41,.38)+vec3(.001,.003,0.),wet);
        // Weed clings below the high water mark.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.026,.010)*face.w,(1.-smoothstep(-.1,.55,splash))*.72*smoothstep(-.2,.6,faceUp.y));`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.9,.34,wet);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*face.xyz*${relief.toFixed(2)});
        #ifdef STANDARD
          // Facets finer than a pixel scatter the light of the wet face.
          // Without this each boulder sparkles from the air.
          vec3 acrossX=dFdx(normal),acrossY=dFdy(normal);
          roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(.7,.6*(dot(acrossX,acrossX)+dot(acrossY,acrossY)))));
        #endif`)
  }
  return material
}

// Land across the water. Woodland hides the ground above the bluffs. The
// steep faces below it are bare. Crowns are lit as a rough, lobed surface.
export function headland(sea,{wooded=1}={}){
  const material=new T.MeshLambertMaterial({side:T.DoubleSide})
  material.customProgramCacheKey=()=>'headland'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{stoneMap:scan('stone'),leaves:{value:texture('turf.webp',false)},tide:{value:sea},wooded:{value:wooded}})
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStone;varying vec3 vFace;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvStone=(modelMatrix*vec4(transformed,1.)).xyz;vFace=mat3(modelMatrix)*objectNormal;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vStone;varying vec3 vFace;
      uniform sampler2D stoneMap,leaves;
      uniform float tide,wooded;
      ${triplanar}`)
      .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
        vec3 landUp=normalize(vFace);
        if(landUp.y<0.)landUp=-landUp;
        vec3 broad=texture2D(leaves,vStone.xz*.0061).rgb-vec3(.431,.378,.2);
        vec3 crown=texture2D(leaves,vStone.xz*.021+vStone.y*.013).rgb-vec3(.431,.378,.2),twig=texture2D(leaves,vStone.xz*.083+vStone.y*.05).rgb-vec3(.431,.378,.2);
        float high=vStone.y-tide;
        float bare=max(1.-smoothstep(.42,.68,landUp.y+.5*broad.g),1.-smoothstep(1.2,3.4,high+6.*broad.g));
        float trees=wooded*(1.-bare)*smoothstep(-.10,.02,broad.g+.004*high+.35*crown.g);
        vec4 face=stoneFace(stoneMap,vStone*.071,landUp);
        float coarse=stoneFace(stoneMap,vStone*.017,landUp).w;
        vec3 rock=mix(vec3(.178,.150,.112),vec3(.112,.105,.094),smoothstep(-.1,.12,crown.g))*face.w*mix(1.,coarse,.7);
        rock*=mix(.42,1.,smoothstep(.4,2.,high));
        vec3 meadow=mix(vec3(.11,.115,.042),vec3(.18,.15,.07),smoothstep(-.08,.1,crown.g));
        vec3 wood=vec3(.015,.022,.010)*(1.+2.6*crown.g+2.2*twig.g);
        diffuseColor.rgb=mix(mix(meadow,wood,trees),rock,bare);
        vec3 bumped=normalize(landUp+bare*face.xyz*.9+trees*vec3(crown.r+.8*twig.r,.2,crown.b*2.+twig.b*1.6)*3.1);
        normal=normalize(mat3(viewMatrix)*bumped);`)
  }
  return material
}

// Crowns along a ridge line, picked from the vertices of the land itself.
export function ridgeTrees(mesh,sea,count,seed,plant,{low=3,tall=[7,14],keep=()=>true}={}){
  const {position,normal}=mesh.geometry.attributes
  mesh.updateMatrixWorld()
  const rand=random(seed),p=new T.Vector3(),n=new T.Vector3()
  // Crowns close over the wood, so no two trees stand in the same spot. A
  // grid of cells finds the neighbours of a new one.
  const cell=4,taken=new Map()
  const crowded=(x,z,gap)=>{
    const a=Math.floor(x/cell),b=Math.floor(z/cell)
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
      for(const [u,v] of taken.get((a+i)*8191+b+j)??[])if(Math.hypot(u-x,v-z)<gap)return true
    }
    return false
  }
  let placed=0
  for(let tries=0;tries<count*40&&placed<count;tries++){
    const i=Math.floor(rand()*position.count)
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    n.fromBufferAttribute(normal,i)
    if(p.y<sea+low||Math.abs(n.y)<.55||!keep(p))continue
    const x=p.x+3*(rand()-.5),z=p.z+3*(rand()-.5)
    if(crowded(x,z,3.6))continue
    const key=Math.floor(x/cell)*8191+Math.floor(z/cell)
    taken.set(key,[...taken.get(key)??[],[x,z]])
    // The wind off the water keeps the first rows low and broad. Pines rise
    // behind them.
    const shelter=Math.min(1,Math.max(0,(p.y-sea-low)/5.5))
    // Trees of one age stand together, so height and kind change in patches.
    const age=fractal(x*.031+seed,z*.031),stand=fractal(x*.017,z*.017+seed)
    const h=(tall[0]+(tall[1]-tall[0])*(.15+.85*shelter)*(.3+.7*rand()))*Math.min(1.35,Math.max(.62,1+1.1*age))
    const pine=rand()<.25+.5*shelter+1.4*stand
    plant({x,y:p.y-.6,z,h,w:h*(pine?.55+.25*rand():.85+.5*rand()),kind:pine?'pine':undefined,light:Math.max(.2,.35+.55*rand()+.8*stand)})
    placed++
  }
  return placed
}
