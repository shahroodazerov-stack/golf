import * as T from 'three'
import { texture } from './common.js'
import { material as scan } from './materials.js'
import { canopyShade, canopyUniforms } from './shade.js'
import { timber as wooden } from '../game/grove.js'
import { MAX_NEAR, grownWithin, chooseSpecies, proportions, species } from './species.js'

// Every tree on the course is one of eight scans. Far away it is a picture
// that knows its own surface: colour, normal, depth and how much of the sky
// each leaf can see from inside the crown. Close to the lens the same scan
// returns as timber and several hundred sprigs (see tools/offline/trees.py
// and grove.py). Both are lit by the same light as everything around them.
const names=species.map(s=>s.name)
let grove=null
// The same trees as things to hit.
export let solids=null

export async function loadGrove(){
  const base=import.meta.env.BASE_URL+'assets/'
  const [table,data]=await Promise.all([
    fetch(base+'grove.json').then(r=>r.json()),fetch(base+'grove.bin').then(r=>r.arrayBuffer())
  ])
  grove=names.map(name=>unpack(table[name],data))
  solids=names.map(name=>wooden(table[name],data))
  for(const map of ['trees-albedo.webp','sprigs-albedo.webp'])texture(map,true,false)
  for(const map of ['trees-normal.webp','trees-light.webp','sprigs-normal.webp'])texture(map,false,false)
}

function unpack(t,data){
  const cluster=new Int16Array(data,t.cluster,t.clusters*12)
  const n=t.clusters,corner=new Float32Array(n*8),center=new Int16Array(n*16),light=new Int16Array(n*16),outward=new Int16Array(n*16)
  const index=new Uint16Array(n*6)
  for(let i=0;i<n;i++)for(let k=0;k<4;k++){
    const v=i*4+k
    corner[v*2]=k===0||k===3?-1:1
    corner[v*2+1]=k<2?-1:1
    for(let j=0;j<4;j++){
      center[v*4+j]=cluster[i*12+j]
      light[v*4+j]=cluster[i*12+4+j]
      outward[v*4+j]=cluster[i*12+8+j]
    }
    if(k===3)index.set([v-3,v-2,v-1,v-3,v-1,v],i*6)
  }
  const leaves={
    corner:new T.BufferAttribute(corner,2),center:new T.BufferAttribute(center,4,true),
    light:new T.BufferAttribute(light,4,true),outward:new T.BufferAttribute(outward,4,true),
    // The library shader wants a normal. The sprig supplies its own.
    position:new T.BufferAttribute(new Float32Array(n*12),3),normal:new T.BufferAttribute(new Float32Array(n*12).fill(.577),3)
  }
  const wood={
    position:new T.BufferAttribute(new Int16Array(data,t.position,t.vertices*3),3,true),
    normal:new T.BufferAttribute(new Int8Array(data,t.normal,t.vertices*4),4,true)
  }
  return {leaves,leafIndex:new T.BufferAttribute(index,1),wood,woodIndex:new T.BufferAttribute(new Uint16Array(data,t.index,t.triangles*3),1),bark:t.bark}
}

// x,z of a direction turned by the yaw of the tree, and back.
const turning=/* glsl */`
  vec3 turned(vec3 v,float yaw,float side){
    v.x*=side;
    float c=cos(yaw),s=sin(yaw);
    return vec3(v.x*c+v.z*s,v.y,v.z*c-v.x*s);
  }
  vec3 unturned(vec3 v,float yaw,float side){
    float c=cos(yaw),s=sin(yaw);
    return vec3((v.x*c-v.z*s)*side,v.y,v.z*c+v.x*s);
  }
  vec3 sway(vec3 at,float height,float clock,float seed){
    float gust=.55+.45*sin(clock*.31+at.x*.021+at.z*.017);
    return vec3(1.,0.,.6)*height*height*gust*(.0042*sin(clock*1.7+seed*6.28+at.x*.13)+.0021*sin(clock*3.9+seed*17.));
  }
`

const leafLight=/* glsl */`
  // Leaves pass a third of the light that they do not reflect. Against the
  // sun the edge of a crown glows yellow-green. Needles are too thick for
  // that. For a broad leaf, sheer is 1.
  vec3 leafRadiance(vec3 albedo,vec3 n,vec3 toEye,vec3 toSun,vec3 beam,float open,float sheer){
    float face=dot(n,toSun);
    float through=pow(max(0.,-dot(toEye,toSun)),5.);
    vec3 leaf=albedo*(.12+.88*max(face,0.));
    // Bark is redder than it is green, and opaque.
    float leafy=smoothstep(.98,1.2,albedo.g/max(albedo.r,1e-4));
    vec3 glow=sheer*leafy*albedo*vec3(1.62,1.38,.52)*(.24*max(-face,0.)+1.15*through*open);
    vec3 gloss=vec3(.012)*pow(max(0.,dot(normalize(toEye+toSun),n)),9.);
    return beam*open*(leaf+glow+gloss)*RECIPROCAL_PI;
  }
`

function foliage(uniforms,{vertex,fragment,key}){
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,alphaToCoverage:true})
  material.userData.canopy=false
  material.customProgramCacheKey=()=>'tree-'+key
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,canopyUniforms,uniforms)
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+turning+vertex.head)
      .replace('#include <project_vertex>',vertex.body)
      // Shadow lookups start from the real surface, not from the card.
      .replace('#include <worldpos_vertex>','vec4 worldPosition=vec4(world,1.);')
    shader.fragmentShader='#define CANOPY_TAPS 5\n'+shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+canopyShade+turning+leafLight+fragment.head)
      .replace('#include <map_fragment>',fragment.body)
      .replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(mat3(viewMatrix)*leafNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 toSun=normalize(directionalLights[0].direction*mat3(viewMatrix));
        vec3 toEye=normalize(cameraPosition-leafWorld);
        vec3 inward=unturned(toSun,leafYaw,leafSide);
        float open=clamp(sky.x+dot(sky.yzw,inward),.015,1.);
        open*=canopySun(leafWorld+toSun*leafReach,6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))));
        reflectedLight.directDiffuse=leafRadiance(diffuseColor.rgb,leafNormal,toEye,toSun,directLight.color,open*crevice,sheer);
        // Inside a crown the light of the sky has come through other leaves and
        // off sunlit grass. It has lost its blue.
        reflectedLight.indirectDiffuse*=clamp(.16+1.2*sky.x,0.,1.)*sqrt(crevice)*mix(vec3(1.12,1.04,.68),vec3(1.03,1.,.9),clamp(1.4*sky.x,0.,1.));
      `)
  }
  return material
}

const clock={value:0},msaa={value:1}
// Three of the scans have bark bleached by a tropical sun. Oak and cypress
// on this coast are darker.
const PALE=[4,5,6],SHADED=.54
// The scan of one cypress is almost orange. Weathered wood is grey.
export function weathered(bark){
  const grey=.3*bark[0]+.6*bark[1]+.1*bark[2]
  return bark.map((v,i)=>v+.72*(grey*[1.17,.99,.8][i]-v))
}
// In live play nothing grows between the lens and what it has to show: a
// point in the world and the clearing around it. Zero leaves all in place.
export const sightline={value:new T.Vector4()}

function pictures(){
  return foliage({
    clock,msaa,leafMap:{value:texture('trees-albedo.webp',true,false)},
    shapeMap:{value:texture('trees-normal.webp',false,false)},lightMap8:{value:texture('trees-light.webp',false,false)}
  },{key:'picture',vertex:{head:/* glsl */`
    attribute vec4 plant;
    attribute vec4 build;
    attribute vec2 state;
    uniform float clock;
    varying vec3 vAt;
    varying vec4 vPlant;
    varying vec4 vBuild;
    varying vec2 vState;
  `,body:/* glsl */`
    vec2 toward=normalize(cameraPosition.xz-plant.xz+vec2(1e-4));
    float side=sign(build.z);
    vec3 across=vec3(toward.y,0.,-toward.x);
    vec3 world=plant.xyz+across*position.x*1.12*build.x+vec3(0.,(position.y*1.12+.5)*build.y,0.);
    world+=sway(plant.xyz,position.y+.5,clock,state.y)*build.y*.6;
    vec4 mvPosition=viewMatrix*vec4(world,1.);
    gl_Position=projectionMatrix*mvPosition;
    vec3 seen=unturned(vec3(toward.x,0.,toward.y),plant.w,side);
    vAt=vec3(position.xy*vec2(1.12*side,1.12),atan(seen.x,seen.z)*1.27323954);
    vPlant=plant;
    vBuild=build;
    vState=state;
  `},fragment:{head:/* glsl */`
    varying vec3 vAt;
    varying vec4 vPlant;
    varying vec4 vBuild;
    varying vec2 vState;
    uniform sampler2D leafMap,shapeMap,lightMap8;
    uniform float msaa;
    vec2 tile(vec2 p,float view){
      p=clamp(p/1.12,-.494,.494);
      return vec2((mod(view,8.)+.5+p.x)*.125,1.-(abs(vBuild.z)-.5-p.y)*.125);
    }
    // Slide each picture along its own depth so that neighbouring views
    // agree while the camera travels between them.
    vec2 aligned(vec2 p,float view,float turn){
      float c=cos(turn),s=sin(turn),x=p.x;
      for(int i=0;i<2;i++){
        float z=(textureLod(shapeMap,tile(vec2(x,p.y),view),1.).a-.5)*1.25;
        x=clamp((p.x+z*s)/c,-.55,.55);
      }
      return tile(vec2(x,p.y),view);
    }
  `,body:/* glsl */`
    float leafYaw=vPlant.w,leafSide=sign(vBuild.z);
    bool needles=abs(vBuild.z)<3.5;
    float sheer=needles?.3:1.;
    float hash=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(hash<vState.x)discard;
    float view=floor(vAt.z),part=vAt.z-view;
    vec2 dx=dFdx(vAt.xy)*.1116,dy=dFdy(vAt.xy)*.1116;
    vec2 ua=aligned(vAt.xy,view,part*.78539816),ub=aligned(vAt.xy,view+1.,(part-1.)*.78539816);
    vec4 a=textureGrad(leafMap,ua,dx,dy),b=textureGrad(leafMap,ub,dx,dy);
    // Two pictures laid over each other blur every leaf. Let each clump take
    // one or the other instead, and turn over in its own time.
    vec2 clump=vAt.xy*vec2(19.,23.)+vPlant.xz;
    float whim=.5+.24*sin(clump.x+1.7*sin(clump.y*.83))+.24*sin(clump.y*1.13+1.9*sin(clump.x*.71+2.));
    float w=smoothstep(whim-.06,whim+.06,mix(-.05,1.05,part));
    float cover=mix(a.a,b.a,w);
    // Averaging thins out a distant crown. Restore its density.
    float level=.5*log2(max(dot(dx,dx),dot(dy,dy))*16777216.);
    cover*=1.+.22*max(0.,level);
    float edge=max(fwidth(cover),.02);
    diffuseColor.a=clamp((cover-.42)/edge+.5,0.,1.);
    if(diffuseColor.a<mix(.5,.06,msaa))discard;
    diffuseColor.rgb=mix(a.rgb*a.a,b.rgb*b.a,w)/max(.001,mix(a.a,b.a,w));
    diffuseColor.rgb*=vBuild.w*mix(vec3(.93,.99,1.07),vec3(1.1,1.02,.84),vState.y);
    float woody=1.-smoothstep(.95,1.1,diffuseColor.g/max(1e-4,diffuseColor.r));
    // Weathered wood is grey. The scan of one cypress is almost orange.
    diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(1.17,.99,.8),woody*.72);
    diffuseColor.rgb*=1.-woody*${(1-SHADED).toFixed(2)}*step(4.5,abs(vBuild.z))*step(abs(vBuild.z),7.5);
    vec4 shape=mix(texture2D(shapeMap,ua),texture2D(shapeMap,ub),w);
    vec4 sky=mix(texture2D(lightMap8,ua),texture2D(lightMap8,ub),w).argb;
    sky.yzw=(sky.yzw-.5)*2.5;
    vec3 leafNormal=turned(normalize(shape.xyz*2.-1.+1e-4),leafYaw,leafSide);
    vec3 toLens=normalize(vec3(cameraPosition.x-vPlant.x,0.,cameraPosition.z-vPlant.z));
    vec3 leafWorld=cameraPosition-vViewPosition*mat3(viewMatrix)+toLens*(shape.a-.5)*1.25*vBuild.x;
    float crevice=1.;
    float leafReach=.52*vBuild.x;
  `}})
}

function sprigs(){
  return foliage({
    clock,msaa,sightline,leafMap:{value:texture('sprigs-albedo.webp',true,false)},shapeMap:{value:texture('sprigs-normal.webp',false,false)}
  },{key:'sprig',vertex:{head:/* glsl */`
    attribute vec4 plant;
    attribute vec4 build;
    attribute vec2 state;
    attribute vec2 corner;
    attribute vec4 center;
    attribute vec4 light;
    attribute vec4 outward;
    uniform float clock;
    uniform vec4 sightline;
    varying vec2 vAt;
    varying vec3 vCell;
    varying vec4 vSky;
    varying vec3 vOut,vRight,vUp;
    varying vec4 vPlant;
    varying vec4 vBuild;
    varying vec2 vState;
  `,body:/* glsl */`
    float side=sign(build.z);
    vec3 local=vec3(center.x*build.x,center.y*build.y,center.z*build.x);
    vec3 heart=plant.xyz+turned(local,plant.w,side);
    heart+=sway(plant.xyz,center.y,clock,state.y)*build.y*.6;
    float seed=fract(dot(center.xyz,vec3(127.1,311.7,74.7)));
    heart+=vec3(.7,.25,.5)*.012*build.y*center.y*sin(clock*(2.1+1.7*seed)+seed*40.);
    vec3 back=normalize(cameraPosition-heart);
    vec3 right=normalize(cross(vec3(0.,1.,0.),back)),up=cross(back,right);
    float roll=(seed-.5)*.9+.05*sin(clock*2.3+seed*30.);
    right=right*cos(roll)+up*sin(roll);
    up=cross(back,right);
    float flip=fract(seed*7.)<.5?-1.:1.;
    float radius=center.w*.94*sqrt(build.x*build.y);
    if(sightline.w>0.){
      vec3 line=sightline.xyz-cameraPosition;
      float s=clamp(dot(heart-cameraPosition,line)/dot(line,line),0.,1.);
      float gap=distance(heart,cameraPosition+line*s)-radius*.55;
      radius*=smoothstep(.62,1.,gap/(sightline.w*(.45+.55*s)));
    }
    // Lean each sprig back towards the middle of its own depth. Neighbours
    // then cross instead of stacking like cards.
    vec3 world=heart+(right*corner.x+up*corner.y)*radius+back*radius*.35*(seed-.5);
    vec4 mvPosition=viewMatrix*vec4(world,1.);
    gl_Position=projectionMatrix*mvPosition;
    float picture=floor(outward.w*8.+.5);
    vAt=vec2(corner.x*flip,corner.y)*.5+.5;
    // Four of the scans are saplings. Grown to a full tree they carry more
    // sprigs of the same size, not larger leaves.
    float grown=abs(build.z)<4.5?22.:5.4;
    vCell=vec3(picture,abs(build.z)-1.,clamp(floor(build.y/(grown*1.12)+.42),1.,3.));
    // Two pictures of the broad crown are solid clumps. Use the open pair.
    if(abs(vCell.y-3.)<.5)vCell.z=2.;
    vSky=light*2.;
    vOut=turned(outward.xyz,plant.w,side);
    vRight=right*flip;
    vUp=up;
    vPlant=plant;
    vBuild=build;
    vState=state;
  `},fragment:{head:/* glsl */`
    varying vec2 vAt;
    varying vec3 vCell;
    varying vec4 vSky;
    varying vec3 vOut,vRight,vUp;
    varying vec4 vPlant;
    varying vec4 vBuild;
    varying vec2 vState;
    uniform sampler2D leafMap,shapeMap;
    uniform float msaa;
  `,body:/* glsl */`
    float leafYaw=vPlant.w,leafSide=sign(vBuild.z);
    bool needles=abs(vBuild.z)<3.5;
    float sheer=needles?.3:1.;
    float hash=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(hash>=vState.x)discard;
    vec2 many=vAt*vCell.z,cell=min(floor(many),vCell.z-1.),part=many-cell;
    float pick=floor(mod(vCell.x+cell.x*2.+cell.y*3.+.5,4.));
    if(abs(vCell.y-3.)<.5)pick=2.+floor(mod(pick+cell.y+.5,2.));
    float mirror=mod(cell.x+cell.y,2.)<.5?1.:-1.;
    part.x=.5+(part.x-.5)*mirror;
    vec2 scale=vCell.z*vec2(.248*mirror,.124),dx=dFdx(vAt)*scale,dy=dFdy(vAt)*scale;
    // Averaged needles close up into a sheet. Keep them sharp and let the
    // samples of a pixel do the averaging.
    if(needles){dx*=.42;dy*=.42;}
    vec2 at=vec2((pick+.5+.992*(part.x-.5))*.25,1.-(vCell.y+.5-.992*(part.y-.5))*.125);
    vec4 leaf=textureGrad(leafMap,at,dx,dy);
    vec2 texels=(abs(dx)+abs(dy))*vec2(1024.,2048.);
    float far=max(0.,log2(max(texels.x,texels.y))),cover=leaf.a*(1.+.24*far);
    if(abs(vCell.y-3.)<.5){
      // Fine leaflets merge into a disc when they shrink. Tear it open.
      vec2 p=many*19.+vPlant.xz+vSky.x*40.;
      float torn=sin(p.x+2.*sin(p.y*.7))*sin(p.y+2.*sin(p.x*.6));
      cover=leaf.a*(1.+.06*far)*mix(1.,.72+.62*torn,min(1.,far*.6));
      leaf.rgb*=1.+.3*torn;
    }
    diffuseColor.a=clamp((cover-.44)/max(fwidth(cover),.02)+.5,0.,1.);
    if(diffuseColor.a<mix(.5,.06,msaa))discard;
    diffuseColor.rgb=leaf.rgb*vBuild.w*mix(vec3(.93,.99,1.07),vec3(1.1,1.02,.84),vState.y);
    if(needles)diffuseColor.rgb*=vec3(.94,.84,.9);
    vec3 shape=textureGrad(shapeMap,at,dx,dy).xyz*2.-1.;
    shape.x*=mirror;
    vec3 leafWorld=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 facing=normalize(cameraPosition-leafWorld);
    vec3 tilt=vRight*shape.x+vUp*shape.y+facing*sqrt(max(.04,1.-dot(shape.xy,shape.xy)));
    vec3 leafNormal=normalize(tilt*.72+normalize(vOut)*.7);
    leafWorld+=facing*shape.z*vBuild.y*.03;
    vec4 sky=vSky;
    // Leaves at the back of a sprig sit in the shade of those in front.
    sky*=.72+.38*smoothstep(-.7,.5,shape.z);
    // In full sun the light above is at its limit and a crown would turn into
    // one pale sheet. Between two sprigs there is still a gap that no sun
    // reaches, and a sprig further in stands in the shade of the next.
    float rank=fract(vSky.x*97.3+vOut.x*41.7+vOut.z*23.1);
    float crevice=mix(.16,1.16,smoothstep(-.75,.5,shape.z))*mix(.55,1.16,rank);
    float leafReach=.52*vBuild.x;
  `}})
}

function timber(bark){
  // Half of the trees are mirrored, which turns their triangles inside out.
  // Draw both sides and let the depth test find the outer one. Its normal is
  // right either way.
  const material=new T.MeshStandardMaterial({color:new T.Color(...bark),roughness:.93,side:T.DoubleSide})
  material.customProgramCacheKey=()=>'tree-timber'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{clock,bark:scan('bark')})
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 plant;
      attribute vec4 build;
      attribute vec2 state;
      uniform float clock;
      varying vec3 vBark,vSkin;
      varying vec4 vTurn;
      varying vec2 vState;
      varying float vHigh;
      ${turning}`)
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=turned(normal,plant.w,sign(build.z));')
      .replace('#include <begin_vertex>',`
        vec3 grown=position*1.2;
        vHigh=grown.y;
        // Bark is laid on by position, in metres, so no seam can show.
        vBark=vec3(grown.x*build.x,grown.y*build.y,grown.z*build.x);
        vSkin=normal;
        vTurn=vec4(cos(plant.w),sin(plant.w),sign(build.z),state.y);
        vState=state;
        vec3 transformed=plant.xyz+turned(vec3(grown.x*build.x,grown.y*build.y,grown.z*build.x),plant.w,sign(build.z))+
          sway(plant.xyz,max(0.,grown.y),clock,state.y)*build.y*.6;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D bark;
      varying vec3 vBark,vSkin;
      varying vec4 vTurn;
      varying vec2 vState;
      varying float vHigh;
      // Slope and height of the bark on the two upright faces of a cube and
      // on its top, shared out by the direction of the skin.
      vec3 rind(vec3 at,vec3 share,out vec3 slope){
        vec3 a=texture2D(bark,at.zy).rgb,b=texture2D(bark,at.xy+.37).rgb,c=texture2D(bark,at.xz+.71).rgb;
        vec2 sa=a.xy*2.-1.,sb=b.xy*2.-1.,sc=c.xy*2.-1.;
        slope=share.x*vec3(0.,sa.y,sa.x)+share.y*vec3(sb.x,sb.y,0.)+share.z*vec3(sc.x,0.,sc.y);
        float high=dot(vec3(a.b,b.b,c.b),share);
        return vec3(high,a.b*share.x+b.b*share.y,0.);
      }`)
      .replace('#include <map_fragment>',`
        if(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=vState.x)discard;
        vec3 share=pow(abs(normalize(vSkin)),vec3(5.)).xzy;
        share/=share.x+share.y+share.z;
        vec3 coarseSlope,fineSlope,wideSlope;
        vec3 at=vBark/.75+vTurn.w*3.7;
        // The scan is flat for old bark. Deepen its cracks and lay the same
        // pattern over it five times larger for the plates and furrows.
        float rough=clamp(.5+1.9*(rind(at,share,coarseSlope).x-.5),.12,1.);
        float grain=rind(at*vec3(3.3,2.3,3.3)+.19,share,fineSlope).x;
        float patchy=rind(at*vec3(.21,.13,.21)+.53,share,wideSlope).x;
        float furrow=clamp(.5+2.4*(patchy-.5),.1,1.);
        float close=1.-smoothstep(3.,14.,length(vViewPosition));
        diffuseColor.rgb*=4.*rough*rough*mix(.62,1.25,furrow)*(.62+.38*smoothstep(0.,.5,vHigh))*(1.+close*1.9*(grain-.5));
        // Weather side: grey lichen in blotches, and damp, green feet.
        vec3 skinWorld=vec3(vSkin.x*vTurn.z*vTurn.x+vSkin.z*vTurn.y,vSkin.y,vSkin.z*vTurn.x-vSkin.x*vTurn.z*vTurn.y);
        float lichen=smoothstep(.5,.62,patchy+.22*(grain-.5)+.12*skinWorld.z)*.6;
        float tone=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,1.,.82)*(tone*1.15+.016),lichen);
        float damp=1.-smoothstep(.02,.55,vBark.y+.5*(patchy-.5)+.16*(rough-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.56,.34),damp*.8);`)
      .replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal),nonPerturbedNormal=normal;')
      .replace('#include <normal_fragment_maps>',`
        vec3 bend=coarseSlope*3.1+wideSlope*2.+fineSlope*close*1.7;
        bend.x*=vTurn.z;
        bend=vec3(bend.x*vTurn.x+bend.z*vTurn.y,bend.y,bend.z*vTurn.x-bend.x*vTurn.y);
        bend=mat3(viewMatrix)*bend;
        normal=normalize(normal-(bend-normal*dot(bend,normal)));`)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        // The crown hides most of the sky from its trunk. What arrives comes
        // off sunlit grass and through leaves, and the cracks keep it.
        float under=smoothstep(.9,2.6,vHigh);
        float ambient=dot(reflectedLight.indirectDiffuse,vec3(.3,.6,.1));
        reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,ambient*vec3(1.12,1.,.7),mix(.62,.8,under))*mix(.95,.72,under);
        reflectedLight.indirectSpecular*=.22*furrow;
        // A ridge cannot catch the sun from behind its own trunk.
        float past=smoothstep(-.06,.16,dot(nonPerturbedNormal,directionalLights[0].direction));
        reflectedLight.directDiffuse*=past;
        reflectedLight.directSpecular*=past;`)
  }
  return material
}

const aim=new T.Vector3()
// Keep the view of the player clear before the stroke and of the ball after it.
export function clearSight(r){
  if(!r||r.replay||r.scout||r.putt&&!r.ball){
    sightline.value.w=0
    return
  }
  if(r.state==='flight'||r.state==='result')aim.copy(r.current)
  else aim.set(r.origin.x-.42*Math.cos(r.aim),r.origin.y+.85,r.origin.z-.42*Math.sin(r.aim))
  sightline.value.set(aim.x,aim.y,aim.z,1.25)
}

const cast=/* glsl */`
  attribute vec4 plant;
  attribute vec4 build;
  uniform vec3 toSun;
  varying vec2 vAt;
  void main(){
    float side=sign(build.z);
    vec2 toward=normalize(toSun.xz);
    vec3 across=vec3(toward.y,0.,-toward.x);
    vec3 world=plant.xyz+across*position.x*1.12*build.x+vec3(0.,(position.y*1.12+.5)*build.y,0.);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    float c=cos(plant.w),s=sin(plant.w);
    float view=floor(atan((toward.x*c-toward.y*s)*side,toward.y*c+toward.x*s)*1.27323954+.5);
    vAt=vec2((mod(view,8.)+.5+position.x*side*.99)*.125,1.-(abs(build.z)-.5-position.y*.99)*.125);
  }`

export class Stand{
  constructor(scene,trees){
    this.trees=trees
    const n=this.count=trees.length
    const plant=this.plant=new Float32Array(n*4),build=this.build=new Float32Array(n*4),state=this.state=new Float32Array(n*2)
    trees.forEach((t,i)=>{
      plant.set([t.x,t.y,t.z,t.yaw],i*4)
      build.set([t.across,t.tall,(t.row+1)*t.side,t.tint],i*4)
      state.set([0,t.seed],i*2)
    })
    const geometry=new T.InstancedBufferGeometry()
    const card=new T.PlaneGeometry(1,1)
    geometry.setAttribute('position',card.attributes.position)
    geometry.setAttribute('normal',card.attributes.normal)
    geometry.setIndex(card.index)
    geometry.setAttribute('plant',new T.InstancedBufferAttribute(plant,4))
    geometry.setAttribute('build',new T.InstancedBufferAttribute(build,4))
    geometry.setAttribute('state',this.fades=new T.InstancedBufferAttribute(state,2).setUsage(T.DynamicDrawUsage))
    geometry.instanceCount=n
    this.picture=new T.Mesh(geometry,pictures())
    this.picture.frustumCulled=false
    this.picture.receiveShadow=true
    this.picture.name='stand'
    scene.add(this.picture)
    this.caster=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:{toSun:{value:new T.Vector3()},leafMap:{value:texture('trees-albedo.webp',true,false)}},
      side:T.DoubleSide,vertexShader:cast,
      fragmentShader:'varying vec2 vAt;uniform sampler2D leafMap;void main(){if(texture2D(leafMap,vAt).a<.4)discard;gl_FragColor=vec4(1.);}'
    }))
    this.caster.frustumCulled=false
    this.near=[]
    if(grove){
      const leaf=sprigs()
      grove.forEach((model,row)=>{
        if(!trees.some(t=>t.row===row))return
        const buffers=[4,4,2].map(size=>new T.InstancedBufferAttribute(new Float32Array(MAX_NEAR*size),size).setUsage(T.DynamicDrawUsage))
        const meshes=[[model.leaves,model.leafIndex,leaf],[model.wood,model.woodIndex,timber(weathered(model.bark).map(v=>PALE.includes(row)?v*SHADED:v))]].map(([attributes,index,material])=>{
          const g=new T.InstancedBufferGeometry()
          for(const [name,value] of Object.entries(attributes))g.setAttribute(name,value)
          g.setIndex(index)
          ;['plant','build','state'].forEach((name,i)=>g.setAttribute(name,buffers[i]))
          g.instanceCount=0
          const mesh=new T.Mesh(g,material)
          mesh.frustumCulled=false
          mesh.receiveShadow=true
          mesh.visible=false
          scene.add(mesh)
          return mesh
        })
        this.near[row]={buffers,meshes}
      })
    }
    this.eye=new T.Vector3(1e9,0,0)
    this.gaze=new T.Quaternion()
    this.view=new T.Matrix4()
    this.frustum=new T.Frustum()
    this.middle=new T.Vector3()
    this.zoom=0
    this.time=-1e9
    this.fading=false
    this.order=[]
  }

  update(camera,time,samples=4,height=720){
    clock.value=time
    msaa.value=samples>1?1:0
    if(!grove)return
    const zoom=Math.tan(Math.PI/10)/Math.tan(camera.fov*Math.PI/360)
    const pixel=2*Math.tan(camera.fov*Math.PI/360)/height
    const step=time-this.time,moved=this.eye.distanceTo(camera.position)
    // A cut swaps the trees at once. A moving camera trades them over a
    // third of a second, so that no tree rests between its two forms.
    const cut=moved>6||step<0||step>.5||Math.abs(zoom/this.zoom-1)>.3
    if(!this.fading&&moved<.1&&Math.abs(zoom-this.zoom)<.01&&this.gaze.angleTo(camera.quaternion)<.01){
      this.time=time
      return
    }
    this.eye.copy(camera.position)
    this.gaze.copy(camera.quaternion)
    // Trees beside and behind the lens keep their form and are not drawn.
    // One above the picture may still stand in the water below it.
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const {planes}=this.frustum,sides=[planes[0],planes[1],planes[5]]
    this.zoom=zoom
    this.time=time
    const {plant,build,state,order}=this
    order.length=0
    for(let i=0;i<this.count;i++){
      const range=Math.hypot(plant[i*4]-camera.position.x,plant[i*4+2]-camera.position.z)
      const reach=grownWithin(build[i*4],build[i*4+1],zoom,pixel)
      const ratio=range/reach
      if(ratio<(state[i*2]>0?1.16:1)||state[i*2]>0&&!cut)order.push([ratio,i])
      else state[i*2]=0
    }
    order.sort((a,b)=>a[0]-b[0])
    const counts=[]
    let room=MAX_NEAR
    this.fading=false
    for(const [ratio,i] of order){
      const goal=ratio<1.16?1:0
      const across=build[i*4],tall=build[i*4+1],wide=.65*Math.hypot(across,tall)
      this.middle.set(plant[i*4],plant[i*4+1]+tall/2,plant[i*4+2])
      if(sides.some(side=>side.distanceToPoint(this.middle)<-wide)){
        state[i*2]=goal
        continue
      }
      if(!room){
        state[i*2]=0
        continue
      }
      room--
      const fade=cut?goal:Math.min(1,Math.max(0,state[i*2]+(goal?3:-3)*step))
      state[i*2]=fade
      if(fade!==goal)this.fading=true
      if(fade<=0)continue
      const row=Math.abs(build[i*4+2])-1,{buffers}=this.near[row],k=counts[row]=(counts[row]??-1)+1
      buffers[0].array.set(plant.subarray(i*4,i*4+4),k*4)
      buffers[1].array.set(build.subarray(i*4,i*4+4),k*4)
      buffers[2].array.set(state.subarray(i*2,i*2+2),k*2)
    }
    this.fades.needsUpdate=true
    this.near.forEach((entry,row)=>{
      const count=(counts[row]??-1)+1
      for(const mesh of entry.meshes){
        mesh.visible=count>0
        mesh.geometry.instanceCount=count
      }
      if(count)for(const buffer of entry.buffers)buffer.needsUpdate=true
    })
  }

  cast(renderer,camera,direction){
    this.caster.material.uniforms.toSun.value.copy(direction)
    renderer.autoClear=false
    renderer.render(this.caster,camera)
    renderer.autoClear=true
  }

  dispose(){
    this.caster.material.dispose()
  }
}

// Trees are listed while a scene is laid out and raised together at the end.
export function plant(scene,{x,y,z,h,w,kind,light=1,yaw,seed}){
  const list=scene.userData.trees??=[]
  const hash=n=>{
    const v=Math.sin(x*12.9898+z*78.233+n*37.719)*43758.5453
    return v-Math.floor(v)
  }
  const row=chooseSpecies(kind,h,w,hash(1),scene.userData.coastal)
  const {across,tall}=proportions(row,h,w)
  list.push({x,y,z,row,across,tall,yaw:yaw??hash(2)*2*Math.PI,side:hash(3)<.5?-1:1,
    tint:(.86+.28*hash(4))*Math.min(1.15,Math.max(.78,.82+.2*light)),seed:seed??hash(5)})
}

export function raise(scene){
  const list=scene.userData.trees
  delete scene.userData.trees
  if(!list?.length)return null
  return scene.userData.stand=new Stand(scene,list)
}

export function cypress(scene,x,y,z,h,w){
  plant(scene,{x,y,z,h,w,kind:'cypress'})
}

// The planting plans were written for a painter that grew each crown from
// strokes. Keep its vocabulary and hand every tree to the stand.
export function canopy(){
  const list=[]
  const add=(kind,root,h,w,light)=>{list.push({kind,x:root.x,y:root.y,z:root.z,h,w,light})}
  return {
    oak:(root,h,w,o={})=>add('oak',root,h,w,o.light),
    pine:(root,h,w,o={})=>add('pine',root,h,w,o.light),
    sycamore:(root,h,w)=>add('oak',root,h,w,1.1),
    forkedOak:root=>add('oak',root,8.4,9.2,1),
    spray(root,width,height){
      add('scrub',{x:root.x,y:root.y-height*1.02,z:root.z},height*2.15,width*2.1,1)
    },
    finish(scene){for(const tree of list)plant(scene,tree)}
  }
}
