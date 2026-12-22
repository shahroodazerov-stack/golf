import {cullGrid} from './visibility.js'
import * as T from 'three'
import { random } from '../game/course.js'
import { RADIUS } from '../game/physics.js'
import { mesh } from './common.js'
import { SOLES, greenGrid, groundCode, groundUniforms, turfLight, underfoot } from './ground.js'
import { GroundLight } from './shade.js'
import { behindCliff } from './cliff.js'

export function surfaceMesh(course) {
  // Dense samples across sand lips, tee boxes and the putting surface.
  // Columns follow each dogleg so extra precision stays near the player.
  const cols=[],rows=[]
  const sixth=course.number===6
  const eighth=course.number===8
  // The ninth survey looks obliquely across the woods beyond the stand.
  // Carry that inland slope past the far corner of the water plane.
  if(course.number===9)for(let x=-697;x< -187;x+=17)cols.push(x)
  // A cliff needs its rim where the turf ends, even far from play.
  const rim=new Set()
  if(course.coast)for(let x=-168;x<=168;x+=6)for(let d=-60;d<course.length+110;d+=8){
    const at=course.center(Math.min(d,course.length))+x
    if(Math.abs(course.shore(at,d))<5&&course.height(at,-d)>course.sea+3){
      for(let k=-1;k<2;k++)rim.add(Math.round(x/6)+k)
      break
    }
  }
  for(let x=-187;x<189;){
    cols.push(x)
    const dense=Math.abs(x)<9||sixth&&x>-34&&x<-11||course.number===3&&x>34&&x<47
    x+=dense?.34:Math.abs(x)<34?.52:Math.abs(x)<68?1.35:rim.has(Math.round(x/6))?2.4:6
  }
  for(let d=-93;d<course.length+(course.number===9?198:138);){
    if(eighth&&d>=241.8&&d<242.8){
      for(let i=-8;i<=8;i++)rows.push(242.3+.058*i)
      d=243
    }
    rows.push(d)
    const dense=d<14||course.number===14&&d>232&&d<267||course.number===13&&d>232&&d<321||course.number===16&&d>220&&d<302||course.number===3&&d>242&&d<285||course.number===2&&d>235&&d<311||d>course.length-28||sixth&&d>240&&d<304||eighth&&d>203&&d<339
    if(d<-8||d>course.length+32)d+=course.number===9&&d>0?(d<600?1.12:2.7):3.6
    else d+=dense?.32:.74
  }
  const n=cols.length*rows.length, xyz=new Float32Array(n*3), cut=new Float32Array(n*4)
  const coast=new Float32Array(n*2),lane=new Float32Array(n*2),indices=[]
  let i=0
  for(const row of rows) {
    const cx=course.center(Math.min(row,course.length))
    const bend=course.center(Math.min(row+.5,course.length))-course.center(Math.min(row-.5,course.length))
    // Follow the diagonal rim rather than cutting triangles across
    // the steep drop. Ramp back into the regular grid on both sides.
    const lip=eighth?Math.max(0,1-Math.abs(row-242.3)/37):0
    for(let j=0;j<cols.length;j++,i++) {
      const x=cols[j]+cx
      let d=row
      if(lip&&Math.abs(x)<46){
        const edge=course.shelfEdge(x)
        const offset=edge+.1*Math.cos(.14*edge)-242.3
        d+=offset*lip*Math.min(1,(46-Math.abs(x))/18)
      }
      xyz[i*3]=x
      xyz[i*3+1]=course.height(x,-d)
      xyz[i*3+2]=-d
      cut[i*4]=course.cut(x,d)
      cut[i*4+1]=course.green(x,d)
      // Saturate far values before interpolation. At grazing angles
      // MSAA edge samples can otherwise extrapolate the sand sentinel
      // past the lip and leave bright pixels on adjacent fairways.
      cut[i*4+2]=Math.min(2.1,course.sand(x,d))
      cut[i*4+3]=Math.abs(x-course.path(d))-course.pathRadius(d)+Math.max(0,d-course.length+29)
      coast[i*2]=course.shore(x,d)
      xyz[i*3+1]=behindCliff(course,x,d,xyz[i*3+1],coast[i*2])
      coast[i*2+1]=course.teeEdge(x,d)
      // Across and along the hole, for the mower.
      lane[i*2]=cols[j]
      lane[i*2+1]=bend
      if(j && i>=cols.length) {
        const a=i-cols.length,y=k=>xyz[k*3+1]
        // Fold a twisted square along the diagonal that follows the ground,
        // or a crease that runs the other way turns into a staircase.
        const one=y(a-1)+y(i),two=y(a)+y(i-1)
        let other=false
        if(Math.abs(one-two)>.012&&Math.abs(cols[j])<68){
          const middle=2*course.height((xyz[(a-1)*3]+xyz[i*3])/2,(xyz[(a-1)*3+2]+xyz[i*3+2])/2)
          other=Math.abs(two-middle)<Math.abs(one-middle)
        }
        if(other)indices.push(a-1,a,i-1, a,i,i-1)
        else indices.push(a-1,a,i, a-1,i,i-1)
      }
    }
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(xyz,3))
  geom.setAttribute('zones',new T.BufferAttribute(cut,4))
  geom.setAttribute('bank',new T.BufferAttribute(coast,2))
  geom.setAttribute('lane',new T.BufferAttribute(lane,2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  easeSand(geom.attributes.normal,cut,cols.length,rows.length)
  return {geom,cols:cols.length,rows:rows.length}
}

// The foot of a bunker's bank is a crease narrower than the grid. Where it
// runs across the columns the shade would step from one to the next and hang
// in bars. Spread the turn over the neighbours, for the light alone.
function easeSand(normal,cut,wide,long){
  const n=normal.array,inside=[]
  for(let i=wide;i<wide*(long-1);i++){
    if(cut[i*4+2]<.5&&i%wide&&i%wide<wide-1)inside.push(i)
  }
  const next=new Float32Array(inside.length*3)
  for(let pass=0;pass<3;pass++){
    inside.forEach((i,k)=>{
      // Leave the edge itself crisp.
      const w=Math.min(1,(.5-cut[i*4+2])*1.6)
      let length=0
      for(let a=0;a<3;a++){
        let sum=0
        for(let v=-1;v<2;v++)for(let u=-1;u<2;u++)sum+=(u?1:2)*(v?1:2)*n[(i+v*wide+u)*3+a]
        const value=next[k*3+a]=n[i*3+a]*(1-w)+w*sum/16
        length+=value*value
      }
      for(let a=0;a<3;a++)next[k*3+a]/=Math.sqrt(length)
    })
    inside.forEach((i,k)=>{for(let a=0;a<3;a++)n[i*3+a]=next[k*3+a]})
  }
}

const varyings=/* glsl */`
varying vec4 vAreas;
varying vec2 vShore;
varying vec2 vLane;
varying vec3 vTerrain;
varying vec3 vRise;
`
const vertexHead='attribute vec4 zones;attribute vec2 bank;attribute vec2 lane;\n'+varyings
const vertexBody='#include <begin_vertex>\nvAreas=zones;vTerrain=position;vShore=bank;vLane=lane;vRise=normal;'

const helpers=/* glsl */`
uniform sampler2D shade;
uniform float showGrid,pinShade,clock,rollShadow,ballSize,fieldReach;
uniform vec3 fly,lightDir,ball;
uniform vec4 thicket;
uniform vec2 gridForward,shadeSize,shadeOffset;
`

// Sunlight that reaches this point of the ground: the baked shade of the
// trees, the ball and the flagstick. The last two are traced exactly.
const sunMask=/* glsl */`
  float ballShade(vec3 at){
    vec3 offset=ball-at;
    float travel=dot(offset,lightDir);
    if(travel<=0.||travel>.6)return 1.;
    float away=length(offset-lightDir*travel),blur=.0026+.011*travel;
    return 1.-(1.-smoothstep(ballSize-blur,ballSize+blur,away))*smoothstep(0.,.012,travel);
  }
  // The sphere hides a cone of sky around the point where it rests.
  float ballHollow(vec3 at){
    vec3 offset=ball-at;
    float d=max(dot(offset,offset),ballSize*ballSize*.6);
    return 1.-.86*clamp(ballSize*ballSize/d*max(0.,offset.y)/sqrt(d),0.,1.);
  }
  float stickShade(vec3 at){
    if(pinShade<.5)return 1.;
    vec2 rel=at.xz-cup.xz,axis=normalize(lightDir.xz);
    float tangent=lightDir.y/length(lightDir.xz);
    float span=-dot(rel,axis),side=dot(rel,vec2(-axis.y,axis.x));
    float high=at.y-cup.y+span*tangent;
    float radius=.004+.0048*max(0.,span)+.49*fwidth(side);
    float pole=(1.-smoothstep(.007,.007+radius,abs(side)))*smoothstep(-.01,.03,span)*(1.-smoothstep(2.28,2.32,high));
    float flySide=dot(fly.xz,vec2(-axis.y,axis.x));
    float u=side/(abs(flySide)<.01?.01:flySide);
    float y=high+u*(2.275-fly.y+dot(fly.xz,axis)*tangent);
    float fringe=.056+.49*fwidth(u);
    float cloth=smoothstep(-fringe,fringe,min(u,1.-u))*(1.-smoothstep(.142,.202,abs(y-2.112)));
    return 1.-max(pole*min(.86,.009/radius),cloth*.8);
  }
`

const surface=/* glsl */`
  vec3 riseWorld=normalize(vRise);
  Ground g=groundAt(vTerrain,riseWorld,vAreas,vShore,vLane);
  float lensRange=length(cameraPosition-vTerrain);
  vec2 shadeUv=(vTerrain.xz-shadeOffset)/shadeSize;
  vec4 light=texture2D(shade,vec2(shadeUv.x,1.-shadeUv.y));
  float sun=light.r*ballShade(vTerrain)*stickShade(vTerrain);
  // What stands nearby hides some sky, but never with the edge of its shadow.
  float around=texture2D(shade,vec2(shadeUv.x,1.-shadeUv.y),3.5).g;
  // A shoe hides the sky from the turf it stands in.
  float beside=max(0.,underfoot(vTerrain.xz).x);
  float skylight=g.hollow*mix(.74,1.,around)*ballHollow(vTerrain)*(1.-.82*exp(-beside/.035));
  // Where single blades are drawn, the ground between them is thatch.
  float planted=g.grass*smoothstep(.004,.03,g.tall)*(1.-smoothstep(fieldReach*.45,fieldReach*.95,lensRange))*step(.01,fieldReach);
  planted=max(planted,g.grass*smoothstep(.005,.011,g.tall)*thicket.w*clamp((1.-distance(vTerrain.xz,thicket.xy)/thicket.z)/.68,0.,1.));
  g.albedo*=mix(vec3(1.),vec3(.62,.56,.52),planted*.8);
  float hole=length(vTerrain.xz-cup.xz);
  if(hole<.0585){
    // Look down into the cup: an inch of soil above a white liner.
    vec3 ray=normalize(vTerrain-cameraPosition);
    vec2 p=vTerrain.xz-cup.xz;
    float a=max(1e-5,dot(ray.xz,ray.xz)),b=dot(p,ray.xz),r=.054;
    float wall=(-b+sqrt(max(0.,b*b-a*(dot(p,p)-r*r))))/a;
    float deep=-ray.y*wall;
    vec2 hit=p+ray.xz*wall;
    float lining=smoothstep(.024,.027,deep);
    vec2 axis=normalize(lightDir.xz);
    float reach=(dot(hit,axis)+r)*lightDir.y/length(lightDir.xz);
    float lit=smoothstep(.6,-.2,dot(hit,axis)/r)*(1.-smoothstep(reach*.8,reach*1.2+.004,deep));
    vec3 inside=mix(vec3(.075,.052,.034),vec3(.66,.67,.66),lining);
    if(deep>.106)inside=vec3(.03);
    // Little of the blue sky gets this far. Most of the light has come off
    // the turf at the rim and the bright side of the wall.
    inside*=mix(vec3(1.),vec3(1.38,1.06,.6),smoothstep(.004,.05,deep));
    float inCup=1.-smoothstep(.0525,.0555,hole);
    g.albedo=mix(g.albedo*mix(.75,1.,smoothstep(.0545,.0585,hole)),inside,inCup);
    sun=mix(sun,sun*lit,inCup);
    skylight=mix(skylight,.42*exp(-13.*deep),inCup);
    g.grass*=1.-inCup;
    g.bump*=1.-inCup;
  }
  diffuseColor.rgb=g.albedo;
`

const lit=/* glsl */`
  #include <lights_fragment_end>
  vec3 toEye=normalize(cameraPosition-vTerrain);
  vec3 leafy=turfRadiance(g.albedo,bumped,riseWorld,toEye,lightDir,g.lean,g.grass);
  // Where the ground turns from the sun, a grain that still faces it stands
  // in the shade of the grains in front. Without this a bunker's far bank
  // sparkles with lit specks along the edge of its own shadow.
  float rake=dot(riseWorld,lightDir),facing=max(1e-3,dot(bumped,lightDir));
  float grazed=min(1.,(1.55*max(0.,rake)+.035*smoothstep(-.05,.1,rake))/facing);
  reflectedLight.directDiffuse*=mix(grazed,1.,g.rock);
  reflectedLight.directSpecular*=mix(grazed,1.,g.rock);
  reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,directLight.color*leafy,g.grass)*sun;
  // Between standing leaves there is no smooth face to mirror the sky.
  reflectedLight.directSpecular*=sun*(1.-.9*g.grass);
  reflectedLight.indirectDiffuse*=skylight*turfNap(toEye,g.lean,g.grass);
  reflectedLight.indirectSpecular*=skylight*(1.-.82*g.grass);
`

export function terrain(scene,c,shade){
  const baked=new GroundLight(shade.size,shade.offset,shade.map)
  const state={
    ...groundUniforms(c),shade:{value:baked.target.texture},shadeSize:{value:shade.size},shadeOffset:{value:shade.offset},
    pinShade:{value:0},fly:{value:new T.Vector3()},lightDir:{value:c.sun.clone()},
    gridForward:{value:new T.Vector2(0,-1)},ball:{value:c.tee.clone()},ballSize:{value:RADIUS},
    rollShadow:{value:0},showGrid:{value:0},clock:{value:0},fieldReach:{value:0},thicket:{value:new T.Vector4(0,0,1,0)},
    soles:{value:Array.from({length:SOLES},()=>new T.Vector4(1e5,0,0,0))}
  }
  const code=groundCode(c),name=c.number+(c.aerial?'a':'')
  const mat=new T.MeshStandardMaterial({roughness:1})
  mat.userData.canopy=false
  mat.customProgramCacheKey=()=>'ground-'+name
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,state)
    shader.vertexShader=vertexHead+shader.vertexShader.replace('#include <begin_vertex>',vertexBody)
    shader.fragmentShader=varyings+helpers+shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+code+turfLight+underfoot+sunMask+greenGrid)
      .replace('#include <map_fragment>',surface)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=g.gloss;')
      .replace('#include <normal_fragment_maps>',`
        vec3 bumped=normalize(riseWorld+mix(vec3(g.bump.x,0.,g.bump.y)*.78,g.relief,g.rock));
        normal=normalize(mat3(viewMatrix)*bumped);`)
      .replace('#include <lights_fragment_end>',lit)
      .replace('#include <opaque_fragment>',`
        if(showGrid>.001&&vAreas.y<1.5){
          vec4 grid=slopeGrid(vTerrain.xz-cup.xz,gridForward,riseWorld,vAreas.y,clock,showGrid);
          outgoingLight=mix(outgoingLight,grid.rgb*max(.6,dot(directLight.color,vec3(.12))),grid.a);
        }
        #include <opaque_fragment>`)
  }
  const {geom,cols,rows}=surfaceMesh(c)
  const ground=mesh(scene,geom,mat,0,0,0,false)
  ground.name='ground'
  cullGrid(ground,cols,rows)
  scene.userData.ground={mesh:ground,state,baked,code,course:c,name}
  return state
}

export function shadeMap(course) {
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const size=new T.Vector2(170+Math.abs(course.turn),course.length+160)
  const offset=new T.Vector2(Math.min(course.turn,0)-85,-course.length-90)
  const g=canvas.getContext('2d')
  g.fillStyle='white'
  g.fillRect(0,0,canvas.width,canvas.height)
  g.scale(canvas.width/size.x,canvas.height/size.y)
  g.translate(-offset.x,-offset.y)
  const map=new T.CanvasTexture(canvas)
  const rng=random(7919*course.number)
  function shadow(x,z,h,w) {
    g.save()
    const dir=course.sun, dist=h/dir.y
    g.translate(x,z)
    g.rotate(Math.atan2(-dir.z,-dir.x))
    const tree=h>3
    if(!tree&&course.number===8&&z< -143&&z> -291){
      // Low light stretches the silhouettes across the narrow cut.
      g.fillStyle='rgba(0,0,0,.83)'
      g.beginPath()
      g.ellipse(dist*.87,0,dist*.083,w*.21,0,0,2*Math.PI)
      g.ellipse(dist*.58,0,dist*.26,w*.42,0,0,2*Math.PI)
      g.fill()
      for(const side of [-1,1])g.fillRect(0,w*(side*.19-.105),dist*.45,w*.21)
    }else if(!tree){
      g.fillStyle='rgba(0,0,0,.49)'
      g.beginPath()
      g.ellipse(dist*.44,0,dist*.48,w*.55,0,0,2*Math.PI)
      g.fill()
    }else{
      // Project clusters rather than one dark symmetric spot per tree.
      g.fillStyle='rgba(0,0,0,.38)'
      g.fillRect(0,-h*.009,dist*.72,h*.018)
      g.translate(dist*.715,0)
      g.scale(dist*.31+w*.34,w)
      for(let i=0;i<13;i++){
        const angle=i*2.4,radius=.72*Math.sqrt(i/13)
        const size=.36+rng()*.21
        const dx=Math.cos(angle)*radius,dy=Math.sin(angle)*radius
        const gradient=g.createRadialGradient(dx,dy,0,dx,dy,size)
        gradient.addColorStop(0,'rgba(0,0,0,.66)')
        gradient.addColorStop(.66,'rgba(0,0,0,.56)')
        gradient.addColorStop(1,'rgba(0,0,0,0)')
        g.fillStyle=gradient
        g.fillRect(dx-size,dy-size,2*size,2*size)
      }
    }
    g.restore()
  }
  return {map,size,offset,shadow}
}
