import * as T from 'three'
import {material as scanned} from './materials.js'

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

// Helpers for every surface. Slopes are given in bind space, so detail stays
// put as the bones move, and each one fades before it can shimmer.
const detail=/* glsl */`
  vec3 bend(vec3 n,vec3 slope){
    vec3 g=toView*slope;
    return normalize(n-g+n*dot(g,n));
  }
  // Smooth noise in xyz with its exact gradient.
  vec3 scatter3(vec3 p){
    p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));
    return -1.+2.*fract(sin(p)*43758.5453);
  }
  vec4 bumps(vec3 x){
    vec3 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
    vec4 sum=vec4(0.);
    for(int k=0;k<8;k++){
      vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1);
      vec3 g=scatter3(i+o),w=mix(1.-u,u,o),dw=mix(-du,du,o);
      float v=dot(g,f-o);
      sum.x+=w.x*w.y*w.z*v;
      sum.yzw+=w.x*w.y*w.z*g+v*vec3(dw.x*w.y*w.z,w.x*dw.y*w.z,w.x*w.y*dw.z);
    }
    return sum;
  }
  // A scanned weave or grain laid on the bind pose from three sides. The
  // last value is how the scan's own shade differs from its average.
  vec4 swatch(sampler2D map,float size,vec3 up){
    vec3 w=pow(abs(up),vec3(5.));
    w/=w.x+w.y+w.z;
    vec4 sum=vec4(0.);
    vec3 a=texture2D(map,rest.zy/size).xyz,b=texture2D(map,rest.xz/size).xyz,c=texture2D(map,rest.xy/size).xyz;
    a.xy=2.*a.xy-1.;b.xy=2.*b.xy-1.;c.xy=2.*c.xy-1.;
    sum.xyz-=w.x*vec3(0.,a.y,a.x)+w.y*vec3(b.x,0.,b.y)+w.z*vec3(c.xy,0.);
    sum.w=dot(w,vec3(a.z*a.z,b.z*b.z,c.z*c.z))*4.-1.;
    return sum;
  }
  // How finely the picture samples the bind pose, in metres per pixel.
  float grainSize(){return max(length(dFdx(rest)),length(dFdy(rest)));}
`

// Sunlight that enters skin comes out nearby. Red travels farthest, so the
// edge of a shadow is warm and thin parts glow with the sun behind them. Pores
// shade the reflection, but light from below the surface hardly sees them.
export const flesh=/* glsl */`
  // The sky behind an outline is hidden by the next part of the body.
  // No more can be taken away than there was, or an outline turns orange.
  outgoingLight=max(outgoingLight-totalSpecular*.75*(1.-smoothstep(0.,.42,dot(calm,geometryViewDir))),totalDiffuse);
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 L=directionalLights[0].direction,sun=directionalLights[0].color*RECIPROCAL_PI;
    #ifdef UNDER_CANOPY
      sun*=canopyOpen;
    #endif
    float nl=dot(normal,L),broad=dot(calm,L),open=1.,thrown=1.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if(receiveShadow){
        // Look past the few centimetres of the limb itself, which the
        // shadow map would otherwise count as standing in its own light.
        vec4 through=vDirectionalShadowCoord[0];
        through.z-=.00035*through.w;
        #define SKIN_SHADOW(at) getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,at)
        open=SKIN_SHADOW(through);
        #if NUM_DIR_LIGHTS > 1
          thrown=SKIN_SHADOW(vDirectionalShadowCoord[0]);
        #else
          thrown=saturate(directLight.color.r*RECIPROCAL_PI/max(sun.r,1.e-5));
        #endif
      }
    #endif
    // Only surfaces that turn away from the sun shade themselves. A nose or
    // the peak of a cap still throws its shadow on a cheek that faces it.
    float shade=mix(thrown,open,1.-smoothstep(.06,.3,broad));
    vec3 bleed=vec3(pow(shade,.84),pow(shade,.96),shade);
    vec3 w=vec3(.15,.072,.05)*soft,turn=mix(vec3(nl),vec3(broad),vec3(.85,.5,.25));
    vec3 around=max(vec3(0.),(turn+w)/((1.+w)*(1.+w)));
    outgoingLight+=diffuseColor.rgb*sun*max(around*bleed-max(0.,nl)*thrown,vec3(0.));
    float behind=pow(max(0.,dot(geometryViewDir,-normalize(L+.35*calm))),3.);
    outgoingLight+=sun*open*vec3(.5,.115,.045)*thin*(.3*behind+.17*max(0.,-broad));
  }
  #endif
`
// Loose fibres on cloth catch light at grazing angles.
export const fuzz=/* glsl */`
  {
    // Only along an outline, not in every fold that turns aside.
    float edge=pow(1.-saturate(max(dot(normal,geometryViewDir),dot(calm,geometryViewDir))),3.2);
    vec3 fall=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(diffuseColor.rgb,vec3(.004));
    outgoingLight+=fall*mix(vec3(dot(diffuseColor.rgb,vec3(.333))),diffuseColor.rgb,.8)*edge*nap;
  }
`

// Materials are evaluated in bind space. That keeps the embroidery and the
// surface grain attached to the skin and cloth as the bones move.
export function surface(material,id,pattern,finish='',functions='',relief=''){
  material.customProgramCacheKey=()=>id
  material.onBeforeCompile=shader=>{
    const varyings='varying vec3 rest;\nvarying vec3 lay;\nvarying vec2 cut;\nvarying mat3 toView;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        rest=position; cut=uv; lay=normal;
        #ifdef USE_SKINNING
          toView=normalMatrix*mat3(skinMatrix);
        #else
          toView=normalMatrix;
        #endif`)
    shader.fragmentShader=varyings+detail+functions+'\n'+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+pattern)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nvec3 calm=normal;\n'+relief)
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

// Cloth or leather with a scanned texture, lit as the tile lies on the body.
export function woven(material,id,{scan='twill',size=.16,depth=.7,nap=.4,gloss=0,shade='',finish='',functions='',relief=''}={}){
  const map=scanned(scan)
  surface(material,id,shade,(nap?'outgoingLight-=totalSpecular*.6;':'')+finish+(nap?`const float nap=${nap.toFixed(3)};`+fuzz:''),functions+'uniform sampler2D swatchMap;\n',`
    float near=1.-smoothstep(.0011,.0056,grainSize());
    vec4 pores=swatch(swatchMap,${size.toFixed(4)},lay);
    normal=bend(normal,faceDirection*pores.xyz*${depth.toFixed(3)}*near);
    diffuseColor.rgb*=1.+.4*pores.w*near;
    roughnessFactor*=1.+${gloss.toFixed(3)}*pores.w*near;
  `+relief)
  const compile=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    compile(shader)
    shader.uniforms.swatchMap=map
  }
  return material
}
export const hide=(material,id,options)=>woven(material,id,{scan:'leather',nap:0,depth:.55,gloss:.2,...options})

// Bare and painted metal reflect the captured sky. A shaft a few pixels wide
// averages the reflections around it, as the eye would.
export const slender=`
  roughnessFactor=max(roughnessFactor,min(.62,1.9*fwidth(cut.x)));
`
